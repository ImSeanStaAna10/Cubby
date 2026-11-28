import { expect, test } from "vitest";

import { EnvironmentError, readEnvironment } from "../dist/config/env.js";

const databaseUrl = "postgresql://cubby_test@127.0.0.1:5432/cubby_test";

test("uses the default port with a valid PostgreSQL URL", () => {
  expect(readEnvironment({ DATABASE_URL: databaseUrl })).toStrictEqual({
    port: 3000,
    databaseUrl,
  });
});

test("accepts an explicit port and the postgres URL alias", () => {
  const aliasedUrl = databaseUrl.replace("postgresql:", "postgres:");
  expect(
    readEnvironment({ DATABASE_URL: aliasedUrl, PORT: "65535" }),
  ).toStrictEqual({ port: 65535, databaseUrl: aliasedUrl });
});

test("requires DATABASE_URL", () => {
  for (const value of [undefined, "", "   "]) {
    expect(() => readEnvironment({ DATABASE_URL: value })).toThrow(
      /^DATABASE_URL is required\.$/,
    );
  }
});

test("rejects malformed database URLs without exposing credentials", () => {
  for (const value of [
    "mysql://user:example-only@localhost/cubby",
    "postgresql:///cubby",
    "postgresql://localhost/",
    "postgresql://localhost:bad/cubby",
    "postgresql://user:%oops@localhost/cubby",
  ]) {
    const parse = () => readEnvironment({ DATABASE_URL: value });
    expect(parse).toThrow(EnvironmentError);
    expect(parse).toThrow(/^DATABASE_URL must be a PostgreSQL/);
    expect(parse).not.toThrow(/example-only|%oops/);
  }
});

test("rejects invalid ports", () => {
  for (const port of ["", "0", "-1", "65536", "1.5", "0xff", "1e3", "abc"]) {
    expect(() =>
      readEnvironment({ DATABASE_URL: databaseUrl, PORT: port }),
    ).toThrow(/PORT must be an integer from 1 to 65535/);
  }
});

test("allows one exact HTTPS frontend origin for hosting", () => {
  const origin = "https://cubby-web.example";
  expect(
    readEnvironment({ DATABASE_URL: databaseUrl, WEB_ORIGIN: origin + "/" })
      .webOrigin,
  ).toBe(origin);
  for (const invalid of ["*", origin + "/login", "http://cubby-web.example"]) {
    expect(() =>
      readEnvironment({ DATABASE_URL: databaseUrl, WEB_ORIGIN: invalid }),
    ).toThrow(/^WEB_ORIGIN must be an HTTPS site origin\.$/);
  }
});

const supabaseUrl = "https://example-project.supabase.co";
const publishableKey = "sb_publishable_fixture_only";

test("validates and normalizes Supabase Auth configuration", () => {
  const configuration = readEnvironment({
    DATABASE_URL: databaseUrl,
    SUPABASE_URL: supabaseUrl + "/",
    SUPABASE_PUBLISHABLE_KEY: " " + publishableKey + " ",
  });
  expect(configuration.supabaseAuth).toStrictEqual({
    url: supabaseUrl,
    publishableKey,
  });
});

test("requires both Supabase Auth settings when either is configured", () => {
  for (const auth of [
    { SUPABASE_URL: supabaseUrl },
    { SUPABASE_PUBLISHABLE_KEY: publishableKey },
  ]) {
    expect(() =>
      readEnvironment({ DATABASE_URL: databaseUrl, ...auth }),
    ).toThrow(/SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set together/);
  }
});

test("rejects invalid Supabase Auth settings without printing their values", () => {
  for (const invalidUrl of [
    "http://example-project.supabase.co",
    supabaseUrl + "/auth/v1",
    supabaseUrl + "?option=fixture",
    "https://name:fixture@supabase.example",
  ]) {
    expect(() =>
      readEnvironment({
        DATABASE_URL: databaseUrl,
        SUPABASE_URL: invalidUrl,
        SUPABASE_PUBLISHABLE_KEY: publishableKey,
      }),
    ).toThrow(/^SUPABASE_URL must be an HTTPS project origin\.$/);
  }
  expect(() =>
    readEnvironment({
      DATABASE_URL: databaseUrl,
      SUPABASE_URL: supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture_only",
    }),
  ).toThrow(/^SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key\.$/);
});
