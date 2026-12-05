import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuthenticatedUser } from "../../middleware/auth.js";
import type { VerifyAccessToken } from "../auth/auth.service.js";
import { analyticsController } from "./analytics.controller.js";

export function analyticsRoutes(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken,
) {
  const router = Router();
  router.get(
    "/summary",
    requireAuthenticatedUser(verifyAccessToken),
    analyticsController(prisma),
  );
  return router;
}
