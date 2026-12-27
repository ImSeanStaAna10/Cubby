import { createHash } from "node:crypto";
import { expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import type { AnalyticsSummary } from "../src/analytics/analytics-api";

export const fixtureEmail = "cubby-test@example.com";
export const fixturePassword = "test-only-password";
export const emptyAnalytics: AnalyticsSummary = {
  totals: { cabinets: 0, shelves: 0, entries: 0 },
  byType: [
    { type: "bookmark", count: 0 },
    { type: "note", count: 0 },
    { type: "movie", count: 0 },
    { type: "physical_item", count: 0 },
    { type: "image", count: 0 },
  ],
  byCategory: [],
  recentEntries: [],
};
const fixtureUser = {
  id: "11111111-2222-4333-8444-555555555555",
  email: fixtureEmail,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
  email_confirmed_at: "2026-01-01T00:00:00Z",
};

export async function mockAuth(page: Page) {
  const accountHeaders: string[] = [];
  let signupRedirect = "";
  let signupCount = 0;
  let googleAuthorization: URL | undefined;
  let googleChallenge = "";
  let cancelGoogle = false;
  let accountStatus = 200;
  let currentPassword = fixturePassword;
  let recoveryRequest = { email: "", redirect: "" };
  let recoveryChallenge = "";
  let recoveryStatus = 200;
  let passwordUpdates = 0;

  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const makeToken = (signature: string) =>
    [
      encode({ alg: "HS256", typ: "JWT" }),
      encode({ sub: fixtureUser.id, exp: expiresAt }),
      signature,
    ].join(".");
  const jwt = makeToken("fixture-signature");
  const refreshedJwt = makeToken("fixture-refreshed-signature");
  const isAuthorized = (route: Route) =>
    [jwt, refreshedJwt].some(
      (token) => route.request().headers().authorization === "Bearer " + token,
    );
  const session = {
    user: fixtureUser,
    access_token: jwt,
    token_type: "bearer",
    refresh_token: "fixture-refresh-token",
    expires_in: 3600,
    expires_at: expiresAt,
  };

  await page.route("https://cubby-auth.test/auth/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": request.headers().origin ?? "*",
      "Access-Control-Allow-Headers":
        "apikey, authorization, content-type, x-client-info, x-supabase-api-version",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Expose-Headers": "x-supabase-api-version",
      "x-supabase-api-version": "2024-01-01",
    };
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (
      url.pathname === "/auth/v1/authorize" &&
      url.searchParams.get("provider") === "google"
    ) {
      googleAuthorization = url;
      googleChallenge = url.searchParams.get("code_challenge") ?? "";
      const callback = new URL(url.searchParams.get("redirect_to") ?? "");
      if (cancelGoogle) {
        callback.hash = "error=access_denied&error_description=Fixture+denial";
      } else {
        callback.searchParams.set("code", "fixture-google-code");
      }
      return route.fulfill({
        status: 302,
        headers: { location: callback.href },
      });
    }
    if (url.pathname === "/auth/v1/signup") {
      signupCount += 1;
      signupRedirect = url.searchParams.get("redirect_to") ?? "";
      return route.fulfill({
        json: { user: fixtureUser, session: null },
        headers,
      });
    }
    if (url.pathname === "/auth/v1/recover") {
      const requestBody = request.postDataJSON();
      recoveryRequest = {
        email: requestBody.email,
        redirect: url.searchParams.get("redirect_to") ?? "",
      };
      if (recoveryStatus !== 200) {
        return route.fulfill({
          status: recoveryStatus,
          json: {
            code: "over_email_send_rate_limit",
            message: "Fixture rate limit",
          },
          headers,
        });
      }
      recoveryChallenge = requestBody.code_challenge;
      return route.fulfill({ json: {}, headers });
    }
    if (url.pathname === "/auth/v1/token") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "refresh_token") {
        return route.fulfill({
          json: { ...session, access_token: refreshedJwt },
          headers,
        });
      }
      if (
        grant === "password" &&
        request.postDataJSON()?.password !== currentPassword
      ) {
        return route.fulfill({
          status: 400,
          json: {
            code: "invalid_credentials",
            message: "Fixture credentials rejected",
          },
          headers,
        });
      }
      const code = grant === "pkce" ? request.postDataJSON()?.auth_code : null;
      if (code === "fixture-google-code" || code === "fixture-recovery-code") {
        const google = code === "fixture-google-code";
        const verifier = request.postDataJSON()?.code_verifier ?? "";
        const challenge = createHash("sha256")
          .update(verifier)
          .digest("base64url");
        if (challenge !== (google ? googleChallenge : recoveryChallenge)) {
          return route.fulfill({
            status: 400,
            json: {
              code: "bad_code_verifier",
              message: "Fixture code verifier rejected",
            },
            headers,
          });
        }
        if (google) {
          googleChallenge = "";
          return route.fulfill({
            json: {
              ...session,
              user: { ...fixtureUser, app_metadata: { provider: "google" } },
            },
            headers,
          });
        }
        recoveryChallenge = "";
      }
      return route.fulfill({ json: session, headers });
    }
    if (url.pathname === "/auth/v1/logout") {
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === "/auth/v1/user") {
      if (request.method() === "PUT") {
        if (request.headers().authorization !== "Bearer " + jwt) {
          return route.fulfill({ status: 401, headers });
        }
        const password = request.postDataJSON()?.password;
        if (password === currentPassword) {
          return route.fulfill({
            status: 422,
            json: {
              code: "same_password",
              message: "Fixture password unchanged",
            },
            headers,
          });
        }
        currentPassword = password;
        passwordUpdates += 1;
      }
      return route.fulfill({ json: fixtureUser, headers });
    }
    return route.fulfill({ status: 404, headers });
  });

  await page.route("**/api/auth/me", async (route) => {
    const authorization = route.request().headers().authorization ?? "";
    accountHeaders.push(authorization);
    if (!isAuthorized(route)) return route.fulfill({ status: 401 });
    if (accountStatus !== 200) return route.fulfill({ status: accountStatus });
    return route.fulfill({
      json: { id: fixtureUser.id, email: fixtureUser.email },
    });
  });

  await page.route("**/api/profile", async (route) => {
    if (!isAuthorized(route)) {
      await route.fulfill({ status: 401 });
      return;
    }
    await route.fulfill({ json: { displayName: null, avatarUrl: null } });
  });

  await page.route(/\/api\/cabinets\?/, async (route) => {
    if (!isAuthorized(route)) {
      await route.fulfill({ status: 401 });
      return;
    }
    await route.fulfill({ json: { items: [], nextOffset: null } });
  });

  await page.route("**/api/analytics/summary", (route) =>
    isAuthorized(route)
      ? route.fulfill({ json: emptyAnalytics })
      : route.fulfill({ status: 401 }),
  );

  return {
    jwt,
    refreshedJwt,
    accountHeaders,
    /** Expires the stored token and lets Supabase refresh it, as a waking tab does. */
    refreshSession: () =>
      page.evaluate(async () => {
        const key = Object.keys(localStorage).find((name) =>
          name.endsWith("-auth-token"),
        );
        if (!key) throw new Error("Expected a stored session.");
        const read = () => JSON.parse(localStorage.getItem(key) ?? "{}");
        const stored = read();
        localStorage.setItem(key, JSON.stringify({ ...stored, expires_at: 1 }));
        window.dispatchEvent(new Event("visibilitychange"));
        const nextFrame = () =>
          new Promise((resolve) => requestAnimationFrame(resolve));
        while (read().access_token === stored.access_token) await nextFrame();
        // Supabase notifies the app after it stores the session. Let React render.
        await nextFrame();
        await nextFrame();
      }),
    getSignupRedirect: () => signupRedirect,
    getGoogleAuthorization: () => googleAuthorization,
    cancelGoogleSignIn: () => {
      cancelGoogle = true;
    },
    getSignupCount: () => signupCount,
    getRecoveryRequest: () => recoveryRequest,
    getPasswordUpdates: () => passwordUpdates,
    setRecoveryStatus: (status: number) => {
      recoveryStatus = status;
    },
    setAccountStatus: (status: number) => {
      accountStatus = status;
    },
  };
}

export async function submitLogin(page: Page, password = fixturePassword) {
  await page.getByLabel("Email", { exact: true }).fill(fixtureEmail);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function signIntoDashboard(page: Page) {
  await mockAuth(page);
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
}
