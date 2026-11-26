import assert from "node:assert/strict";
import { test } from "node:test";
import { EnvironmentError, readEnvironment } from "../dist/config/env.js";

const databaseUrl = "postgresql://cubby_test@127.0.0.1:5432/cubby_test";

test("uses the default port with a valid PostgreSQL URL", () => {
  assert.deepEqual(readEnvironment({ DATABASE_URL: databaseUrl }), {
    port: 3000,
    databaseUrl,
  });
});

test("accepts an explicit port and the postgres URL alias", () => {
  const aliasedUrl = databaseUrl.replace("postgresql:", "postgres:");
  assert.deepEqual(
    readEnvironment({ DATABASE_URL: aliasedUrl, PORT: "65535" }),
    { port: 65535, databaseUrl: aliasedUrl },
  );
});

test("requires DATABASE_URL", () => {
  for (const value of [undefined, "", "   "]) {
    assert.throws(() => readEnvironment({ DATABASE_URL: value }), {
      name: "Error",
      message: "DATABASE_URL is required.",
    });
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
    assert.throws(
      () => readEnvironment({ DATABASE_URL: value }),
      (error) => {
        assert.ok(error instanceof EnvironmentError);
        assert.match(error.message, /^DATABASE_URL must be a PostgreSQL/);
        assert.doesNotMatch(error.message, /example-only|%oops/);
        return true;
      },
    );
  }
});

test("rejects invalid ports", () => {
  for (const port of ["", "0", "-1", "65536", "1.5", "0xff", "1e3", "abc"]) {
    assert.throws(
      () => readEnvironment({ DATABASE_URL: databaseUrl, PORT: port }),
      /PORT must be an integer from 1 to 65535/,
    );
  }
});
