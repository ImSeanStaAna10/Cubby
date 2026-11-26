import express from "express";
import type { PrismaClient } from "./generated/prisma/client.js";
import { handleError, notFound } from "./middleware/errors.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import type { VerifyAccessToken } from "./modules/auth/auth.service.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import type { AvatarStorageFactory } from "./modules/profile/avatar-storage.js";
import { profileRoutes } from "./modules/profile/profile.routes.js";

export function createApp(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken = async () => ({
    outcome: "unavailable",
  }),
  avatarStorage?: AvatarStorageFactory,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api/health", healthRoutes(prisma));
  app.use("/api/auth", authRoutes(verifyAccessToken));
  app.use(
    "/api/profile",
    profileRoutes(prisma, verifyAccessToken, avatarStorage),
  );
  app.use(notFound);
  app.use(handleError);
  return app;
}
