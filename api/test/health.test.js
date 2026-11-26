import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../dist/app.js";
import { readEnvironment } from "../dist/config/env.js";
import { createPrisma } from "../dist/database/prisma.js";

async function listen(server, onTestFinished) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  return server.address().port;
}

async function requestHealth(onTestFinished, databaseUrl) {
  const prisma = createPrisma(databaseUrl);
  onTestFinished(() => prisma.$disconnect());
  const port = await listen(
    createHttpServer(createApp(prisma)),
    onTestFinished,
  );
  return fetch("http://127.0.0.1:" + port + "/api/health", {
    signal: AbortSignal.timeout(10000),
  });
}

test(
  "GET /api/health returns 200 with a reachable PostgreSQL database",
  { timeout: 15000 },
  async ({ onTestFinished }) => {
    expect(
      process.env.TEST_DATABASE_URL,
      "Set TEST_DATABASE_URL to a disposable PostgreSQL instance.",
    ).toBeTruthy();
    const { databaseUrl } = readEnvironment({
      DATABASE_URL: process.env.TEST_DATABASE_URL,
    });
    const response = await requestHealth(onTestFinished, databaseUrl);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toStrictEqual({ status: "ok" });
  },
);

test(
  "GET /api/health returns 503 when PostgreSQL is unavailable",
  { timeout: 15000 },
  async ({ onTestFinished }) => {
    // Hold a local port and drop connections without speaking PostgreSQL.
    const port = await listen(
      createTcpServer((socket) => socket.destroy()),
      onTestFinished,
    );
    const response = await requestHealth(
      onTestFinished,
      "postgresql://cubby_test@127.0.0.1:" + port + "/cubby_test",
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toStrictEqual({ status: "unavailable" });
  },
);
