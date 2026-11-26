import "dotenv/config";
import { once } from "node:events";
import { createApp } from "./app.js";
import { EnvironmentError, readEnvironment } from "./config/env.js";
import { createPrisma } from "./database/prisma.js";

async function start() {
  const { databaseUrl, port } = readEnvironment(process.env);
  const prisma = createPrisma(databaseUrl);
  const server = createApp(prisma).listen(port);
  await once(server, "listening");
  console.log("Cubby API listening on port", port);

  function shutdown() {
    server.close(() => {
      void prisma.$disconnect().catch(() => {
        console.error("Could not disconnect from PostgreSQL.");
        process.exitCode = 1;
      });
    });
  }

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

void start().catch((error: unknown) => {
  console.error(
    error instanceof EnvironmentError
      ? error.message
      : "Cubby API could not start.",
  );
  process.exitCode = 1;
});
