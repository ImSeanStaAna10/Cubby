import { Router, json } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { imageUpload } from "../../media/image-upload.js";
import type { PrivateImageStorageFactory } from "../../media/private-image-storage.js";
import { requireAuthenticatedUser } from "../../middleware/auth.js";
import type { VerifyAccessToken } from "../auth/auth.service.js";
import { profileController } from "./profile.controller.js";
import { createProfileService } from "./profile.service.js";

export function profileRoutes(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken,
  storage?: PrivateImageStorageFactory,
) {
  const router = Router();
  const controller = profileController(createProfileService(prisma, storage));
  router.use(requireAuthenticatedUser(verifyAccessToken));
  router.get("/", controller.read);
  router.patch("/", json({ limit: "2kb" }), controller.saveName);
  router.put(
    "/avatar",
    imageUpload("avatar", "avatar image"),
    controller.uploadAvatar,
  );
  router.delete("/avatar", controller.clearAvatar);
  return router;
}
