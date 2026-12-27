import cors from "cors";
import express from "express";
import type { PrismaClient } from "./generated/prisma/client.js";
import type { PrivateImageStorageFactory } from "./media/private-image-storage.js";
import { handleError, notFound } from "./middleware/errors.js";
import { analyticsRoutes } from "./modules/analytics/analytics.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import type { VerifyAccessToken } from "./modules/auth/auth.service.js";
import {
  cabinetRoutes,
  shelfRoutes,
} from "./modules/cabinets/cabinets.routes.js";
import { createCabinetService } from "./modules/cabinets/cabinets.service.js";
import {
  createCubbyPlanner,
  type PlanCommand,
} from "./modules/cubby/cubby-plan.js";
import { cubbyRoutes } from "./modules/cubby/cubby.routes.js";
import { createCubbyService } from "./modules/cubby/cubby.service.js";
import { entryRoutes } from "./modules/entries/entries.routes.js";
import { createEntryService } from "./modules/entries/entries.service.js";
import { createImageAnalyzer } from "./modules/entries/smart-add.service.js";
import type { AnalyzeImage } from "./modules/entries/smart-add.service.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { profileRoutes } from "./modules/profile/profile.routes.js";

export function createApp(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken = async () => ({
    outcome: "unavailable",
  }),
  avatarStorage?: PrivateImageStorageFactory,
  cabinetPhotoStorage?: PrivateImageStorageFactory,
  webOrigin?: string,
  entryImageStorage?: PrivateImageStorageFactory,
  analyzeImage: AnalyzeImage = createImageAnalyzer(),
  planCommand: PlanCommand = createCubbyPlanner(),
) {
  const app = express();
  app.disable("x-powered-by");
  if (webOrigin) {
    app.use(
      "/api",
      cors({
        origin: [webOrigin],
        allowedHeaders: ["Authorization", "Content-Type"],
        // Two hours is Chromium's limit. Each cached preflight saves a round trip.
        maxAge: 7200,
      }),
    );
  }
  app.use("/api/health", healthRoutes(prisma));
  app.use("/api/auth", authRoutes(verifyAccessToken));
  app.use("/api/analytics", analyticsRoutes(prisma, verifyAccessToken));
  app.use(
    "/api/profile",
    profileRoutes(prisma, verifyAccessToken, avatarStorage),
  );
  const cabinets = createCabinetService(
    prisma,
    cabinetPhotoStorage,
    entryImageStorage,
  );
  app.use("/api/cabinets", cabinetRoutes(cabinets, verifyAccessToken));
  app.use("/api/shelves", shelfRoutes(cabinets, verifyAccessToken));
  app.use(
    "/api/cubby",
    cubbyRoutes(createCubbyService(prisma, planCommand), verifyAccessToken),
  );
  app.use(
    "/api/entries",
    entryRoutes(
      createEntryService(prisma, entryImageStorage),
      verifyAccessToken,
      analyzeImage,
    ),
  );
  app.use(notFound);
  app.use(handleError);
  return app;
}
