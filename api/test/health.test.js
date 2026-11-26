import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { test } from "node:test";
import { createApp } from "../dist/app.js";
import { readEnvironment } from "../dist/config/env.js";
import { createPrisma } from "../dist/database/prisma.js";

async function listen(server, t) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return server.address().port;
}

async function requestHealth(t, databaseUrl) {
  const prisma = createPrisma(databaseUrl);
  t.after(() => prisma.$disconnect());
  const port = await listen(createHttpServer(createApp(prisma)), t);
  return fetch("http://127.0.0.1:" + port + "/api/health", {
    signal: AbortSignal.timeout(10000),
  });
}

test(
  "GET /api/health returns 200 with a reachable PostgreSQL database",
  { timeout: 15000 },
  async (t) => {
    assert.ok(
      process.env.TEST_DATABASE_URL,
      "Set TEST_DATABASE_URL to a disposable PostgreSQL instance.",
    );
    const { databaseUrl } = readEnvironment({
      DATABASE_URL: process.env.TEST_DATABASE_URL,
    });
    const response = await requestHealth(t, databaseUrl);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { status: "ok" });
  },
);

test(
  "GET /api/health returns 503 when PostgreSQL is unavailable",
  { timeout: 15000 },
  async (t) => {
    // Hold a local port and drop connections without speaking PostgreSQL.
    const port = await listen(
      createTcpServer((socket) => socket.destroy()),
      t,
    );
    const response = await requestHealth(
      t,
      "postgresql://cubby_test@127.0.0.1:" + port + "/cubby_test",
    );
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { status: "unavailable" });
  },
);
