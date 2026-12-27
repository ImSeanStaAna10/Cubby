import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test, vi } from "vitest";
import { createApp } from "../dist/app.js";
import { createPrisma } from "../dist/database/prisma.js";
import { createSupabaseTokenVerifier } from "../dist/modules/auth/auth.service.js";

const token = "test-header.test-payload.test-signature";
const key = "sb_publishable_fixture_only";
const user = {
  id: "11111111-2222-4333-8444-555555555555",
  email: "test@example.com",
  email_confirmed_at: "2026-01-01T00:00:00Z",
  is_anonymous: false,
  user_metadata: { name: "Fixture", private: "excluded from the API response" },
};

async function listen(onTestFinished, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  return "http://127.0.0.1:" + server.address().port;
}

async function startApi(onTestFinished, verifier, webOrigin) {
  const prisma = createPrisma(
    "postgresql://cubby_test@127.0.0.1:5432/cubby_test",
  );
  onTestFinished(() => prisma.$disconnect());
  return listen(
    onTestFinished,
    createServer(createApp(prisma, verifier, undefined, undefined, webOrigin)),
  );
}

async function authFixture(onTestFinished, status, payload) {
  const requests = [];
  const supabase = await listen(
    onTestFinished,
    createServer((request, response) => {
      requests.push({ path: request.url, headers: request.headers });
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(payload));
    }),
  );
  const verifier = createSupabaseTokenVerifier({
    url: supabase,
    publishableKey: key,
  });
  return { api: await startApi(onTestFinished, verifier), requests };
}

function requestMe(api, authorization) {
  return fetch(api + "/api/auth/me", {
    headers: authorization ? { Authorization: authorization } : {},
    signal: AbortSignal.timeout(10000),
  });
}

test("only the configured site can read cross-origin API responses", async ({
  onTestFinished,
}) => {
  const deployedWeb = "https://cubby-web.example";
  const api = await startApi(onTestFinished, undefined, deployedWeb);
  const preflightHeaders = {
    Origin: deployedWeb,
    "Access-Control-Request-Method": "PUT",
    "Access-Control-Request-Headers": "authorization,content-type",
  };
  const response = await fetch(api + "/api/profile/avatar", {
    method: "OPTIONS",
    headers: preflightHeaders,
  });
  expect(response.status).toBe(204);
  expect(response.headers.get("access-control-allow-origin")).toBe(deployedWeb);
  expect(response.headers.get("access-control-allow-methods")).toContain("PUT");
  expect(response.headers.get("access-control-allow-headers")).toBe(
    "Authorization,Content-Type",
  );
  expect(response.headers.get("vary")).toContain("Origin");
  const other = await fetch(api + "/api/profile/avatar", {
    method: "OPTIONS",
    headers: { ...preflightHeaders, Origin: deployedWeb + ".example" },
  });
  expect(other.headers.get("access-control-allow-origin")).toBeNull();
  const withoutToken = await fetch(api + "/api/auth/me", {
    headers: { Origin: deployedWeb },
  });
  expect(withoutToken.status).toBe(401);
  expect(withoutToken.headers.get("access-control-allow-origin")).toBe(
    deployedWeb,
  );
});

test("GET /api/auth/me returns the verified ID and email only", async ({
  onTestFinished,
}) => {
  const { api, requests } = await authFixture(onTestFinished, 200, user);
  const response = await requestMe(api, "Bearer " + token);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toStrictEqual({
    id: user.id,
    email: user.email,
  });
  expect(requests).toHaveLength(1);
  expect(requests[0].path).toBe("/auth/v1/user");
  expect(requests[0].headers.authorization).toBe("Bearer " + token);
  expect(requests[0].headers.apikey).toBe(key);
});

function signedToken(expiresInSeconds, session = "one") {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return [
    encode({ alg: "ES256", typ: "JWT" }),
    encode({
      sub: user.id,
      session_id: session,
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    }),
    "fixture-signature",
  ].join(".");
}

test("shares one Supabase check between requests and reuses it for 30 seconds", async ({
  onTestFinished,
}) => {
  const { api, requests } = await authFixture(onTestFinished, 200, user);
  const authorization = "Bearer " + signedToken(3600);
  const together = await Promise.all(
    Array.from({ length: 6 }, () => requestMe(api, authorization)),
  );
  expect(together.map(({ status }) => status)).toEqual(Array(6).fill(200));
  expect(requests).toHaveLength(1);

  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => vi.useRealTimers());
  const checkedAt = Date.now();
  vi.setSystemTime(checkedAt + 25_000);
  expect((await requestMe(api, authorization)).status).toBe(200);
  expect(requests).toHaveLength(1);

  // Another session of the same account needs its own check.
  await requestMe(api, "Bearer " + signedToken(3600, "two"));
  expect(requests).toHaveLength(2);

  vi.setSystemTime(checkedAt + 31_000);
  expect((await requestMe(api, authorization)).status).toBe(200);
  expect(requests).toHaveLength(3);
});

test("checks a token again after it expires and after every rejection", async ({
  onTestFinished,
}) => {
  const confirmed = await authFixture(onTestFinished, 200, user);
  const rejected = await authFixture(onTestFinished, 401, { code: "bad_jwt" });
  const unavailable = await authFixture(onTestFinished, 503, {});
  const shortLived = "Bearer " + signedToken(10);
  await requestMe(confirmed.api, shortLived);
  await requestMe(confirmed.api, shortLived);
  expect(confirmed.requests).toHaveLength(1);

  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => vi.useRealTimers());
  vi.setSystemTime(Date.now() + 11_000);
  await requestMe(confirmed.api, shortLived);
  expect(confirmed.requests).toHaveLength(2);
  vi.useRealTimers();

  const authorization = "Bearer " + signedToken(3600);
  for (const [{ api, requests }, status] of [
    [rejected, 401],
    [unavailable, 503],
  ]) {
    expect((await requestMe(api, authorization)).status).toBe(status);
    expect((await requestMe(api, authorization)).status).toBe(status);
    expect(requests.length).toBeGreaterThanOrEqual(2);
  }
});

test("rejects absent and malformed credentials before calling Supabase", async ({
  onTestFinished,
}) => {
  const { api, requests } = await authFixture(onTestFinished, 200, user);
  for (const authorization of [
    undefined,
    "Basic " + token,
    "Bearer bad-token",
  ]) {
    const response = await requestMe(api, authorization);
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
    expect(await response.json()).toStrictEqual({
      error: { message: "A valid access token is required." },
    });
  }
  expect(requests).toHaveLength(0);
});

test("returns 401 when Supabase rejects an expired or invalid token", async ({
  onTestFinished,
}) => {
  for (const rejection of [400, 401]) {
    const { api, requests } = await authFixture(onTestFinished, rejection, {
      code: "bad_jwt",
      message: "Token expired or invalid",
    });
    const response = await requestMe(api, "Bearer " + token);
    expect(response.status).toBe(401);
    expect(await response.json()).toStrictEqual({
      error: { message: "A valid access token is required." },
    });
    expect(requests).toHaveLength(1);
  }
});

test("returns 403 for an unconfirmed or anonymous account", async ({
  onTestFinished,
}) => {
  for (const account of [
    { ...user, email_confirmed_at: null },
    { ...user, is_anonymous: true },
  ]) {
    const { api } = await authFixture(onTestFinished, 200, account);
    const response = await requestMe(api, "Bearer " + token);
    expect(response.status).toBe(403);
    expect(await response.json()).toStrictEqual({
      error: { message: "A confirmed email account is required." },
    });
  }
});

test("returns 503 when Supabase Auth is unavailable or rate-limited", async ({
  onTestFinished,
}) => {
  for (const status of [429, 503]) {
    const { api } = await authFixture(onTestFinished, status, {
      message: "Provider failure details",
    });
    const response = await requestMe(api, "Bearer " + token);
    expect(response.status).toBe(503);
    expect(await response.json()).toStrictEqual({
      error: { message: "Authentication service unavailable." },
    });
  }
});

test("returns 503 for a bearer request while Auth is unconfigured", async ({
  onTestFinished,
}) => {
  const api = await startApi(onTestFinished);
  const response = await requestMe(api, "Bearer " + token);
  expect(response.status).toBe(503);
  expect(await response.json()).toStrictEqual({
    error: { message: "Authentication service unavailable." },
  });
});
