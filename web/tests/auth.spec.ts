import { expect, test } from "@playwright/test";
import {
  fixtureEmail,
  fixturePassword,
  mockAuth,
  submitLogin,
} from "./auth-fixture";

test("requires sign-in, verifies the account, and signs out", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login$/);

  await submitLogin(page, "wrong-test-password");
  await expect(page.getByRole("alert")).toContainText(
    "Check your email and password",
  );
  await submitLogin(page);
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText(fixtureEmail, { exact: true })).toBeVisible();
  expect(auth.accountHeaders).toContain("Bearer " + auth.jwt);

  await page.reload();
  await expect(page.getByText(fixtureEmail, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toHaveCount(0);
});

test("validates signup passwords and handles email confirmation", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  await page.goto("/signup");
  await page.getByLabel("Email", { exact: true }).fill(fixtureEmail);
  await page.getByLabel("Password", { exact: true }).fill(fixturePassword);
  const confirmation = page.getByLabel("Confirm password", { exact: true });
  await confirmation.fill("password-does-not-match");
  const submit = page.getByRole("button", { name: "Create account" });
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Your passwords must match.",
  );
  expect(auth.getSignupCount()).toBe(0);

  await confirmation.fill(fixturePassword);
  await submit.click();
  await expect(
    page.getByRole("heading", { name: "Check your inbox" }),
  ).toBeVisible();
  expect(auth.getSignupRedirect()).toBe("http://127.0.0.1:4173/auth/callback");

  await page.goto("/auth/callback?code=fixture-confirmation-code");
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  expect(auth.accountHeaders).toContain("Bearer " + auth.jwt);
});

test("keeps private screens hidden during an API outage and offers retry", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  auth.setAccountStatus(503);
  await page.goto("/login");
  await submitLogin(page);
  await expect(page.getByRole("alert")).toContainText("verify your account");
  await expect(page.getByRole("heading", { name: "Cabinet room" })).toHaveCount(
    0,
  );

  auth.setAccountStatus(200);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
});

test("explains a sleeping API and opens the Room without another click", async ({
  page,
}) => {
  test.slow();
  await mockAuth(page);
  let wake = () => {};
  const awake = new Promise<void>((resolve) => {
    wake = resolve;
  });
  await page.route("**/api/auth/me", async (route) => {
    await awake;
    await route.fallback();
  });
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Waking Cubby up…" }),
  ).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole("status")).toContainText("up to a minute");
  // The account check used to give up after eight seconds.
  await page.waitForTimeout(5500);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Cabinet room" })).toHaveCount(
    0,
  );
  wake();
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
});

test("keeps the open screen and its draft when Supabase refreshes the token", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  // This read only succeeds with the refreshed token, like a request that
  // raced an expired one.
  await page.route("**/api/analytics/summary", (route) =>
    route.request().headers().authorization === "Bearer " + auth.refreshedJwt
      ? route.fallback()
      : route.fulfill({ status: 401 }),
  );
  let savedWith = "";
  let displayName: string | null = null;
  await page.route("**/api/profile", (route) => {
    const request = route.request();
    if (request.method() === "PATCH") {
      savedWith = request.headers().authorization ?? "";
      displayName = request.postDataJSON().displayName;
      return route.fulfill({ json: { displayName } });
    }
    return route.fulfill({ json: { displayName, avatarUrl: null } });
  });
  await page.goto("/login");
  await submitLogin(page);
  const overview = page.getByRole("region", { name: "Collection overview" });
  await expect(overview.getByRole("alert")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Settings" })
    .click();
  const name = page.getByRole("textbox", { name: "Display name" });
  await name.fill("Unsaved name");
  const accountChecks = auth.accountHeaders.length;
  await auth.refreshSession();
  await expect(name).toHaveValue("Unsaved name");
  expect(auth.accountHeaders).toHaveLength(accountChecks);
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved.")).toBeVisible();
  expect(savedWith).toBe("Bearer " + auth.refreshedJwt);

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Room" })
    .click();
  await expect(overview.getByText(/Nothing saved yet/)).toBeVisible();
  await expect(overview.getByRole("alert")).toHaveCount(0);
});

test("rejects sessions the Express API cannot verify", async ({ page }) => {
  const auth = await mockAuth(page);
  auth.setAccountStatus(401);
  await page.goto("/login");
  await submitLogin(page);
  await expect(page.getByRole("alert")).toContainText("sign in again");
  await expect(page.getByRole("heading", { name: "Cabinet room" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("handles an expired confirmation link", async ({ page }) => {
  await mockAuth(page);
  await page.goto("/auth/callback?error=access_denied&error_code=otp_expired");
  await expect(
    page.getByRole("heading", { name: "Confirmation link expired" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to signup" }).click();
  await expect(page).toHaveURL(/\/signup$/);
});

test("signs in with Google through Supabase PKCE and verifies the account", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  auth.setAccountStatus(503);
  await page.goto("/");
  await page.getByRole("button", { name: "Continue with Google" }).click();

  await expect(page.getByRole("alert")).toContainText("verify your account");
  await expect(page.getByRole("heading", { name: "Cabinet room" })).toHaveCount(
    0,
  );
  const authorization = auth.getGoogleAuthorization()?.searchParams;
  expect(authorization?.get("provider")).toBe("google");
  expect(authorization?.get("redirect_to")).toBe(
    "http://127.0.0.1:4173/auth/callback",
  );
  expect(authorization?.get("code_challenge_method")).toBe("s256");
  expect(authorization?.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(auth.accountHeaders).toContain("Bearer " + auth.jwt);

  auth.setAccountStatus(200);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("returns to sign-in after the visitor cancels Google authorization", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  auth.cancelGoogleSignIn();
  await page.goto("/signup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(
    page.getByRole("heading", { name: "Sign-in could not be completed" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "Go back to sign in and try again.",
  );
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeEnabled();
  expect(auth.getSignupCount()).toBe(0);
  expect(auth.accountHeaders).toEqual([]);
});
