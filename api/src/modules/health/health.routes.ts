import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { healthController } from "./health.controller.js";

export function healthRoutes(prisma: PrismaClient) {
  const router = Router();
  router.get("/", healthController(prisma));
  return router;
}
