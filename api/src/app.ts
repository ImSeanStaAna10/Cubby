import express from "express";
import type { PrismaClient } from "./generated/prisma/client.js";
import { handleError, notFound } from "./middleware/errors.js";
import { healthRoutes } from "./modules/health/health.routes.js";

export function createApp(prisma: PrismaClient) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api/health", healthRoutes(prisma));
  app.use(notFound);
  app.use(handleError);
  return app;
}
