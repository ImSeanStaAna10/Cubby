import { Router, json } from "express";
import type { RequestHandler } from "express";
import multer from "multer";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuthenticatedUser } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import type { VerifyAccessToken } from "../auth/auth.service.js";
import { maxAvatarBytes } from "./avatar-image.js";
import type { AvatarStorageFactory } from "./avatar-storage.js";
import { profileController } from "./profile.controller.js";
import { createProfileService } from "./profile.service.js";

const parseAvatar = multer({
  limits: { fileSize: maxAvatarBytes + 1, files: 1, fields: 0, parts: 2 },
}).single("avatar");

const uploadBody: RequestHandler = (request, response, next) => {
  if (!request.is("multipart/form-data")) {
    throw new RequestError(415, "Send a multipart form with one avatar image.");
  }
  parseAvatar(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    next(
      error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
        ? new RequestError(413, "Choose an image that is 5 MiB or smaller.")
        : new RequestError(400, "Send one avatar image in the avatar field."),
    );
  });
};

export function profileRoutes(
  prisma: PrismaClient,
  verifyAccessToken: VerifyAccessToken,
  storage?: AvatarStorageFactory,
) {
  const router = Router();
  const controller = profileController(createProfileService(prisma, storage));
  router.use(requireAuthenticatedUser(verifyAccessToken));
  router.get("/", controller.read);
  router.patch("/", json({ limit: "2kb" }), controller.saveName);
  router.put("/avatar", uploadBody, controller.uploadAvatar);
  router.delete("/avatar", controller.clearAvatar);
  return router;
}
