import { Router, type RequestHandler } from "express";
import { imageUpload } from "../../media/image-upload.js";
import {
  requireAuthenticatedUser,
  type AuthLocals,
} from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import type { VerifyAccessToken } from "../auth/auth.service.js";
import type { createCubbyService } from "./cubby.service.js";

export function cubbyRoutes(
  service: ReturnType<typeof createCubbyService>,
  verifyAccessToken: VerifyAccessToken,
) {
  const router = Router();
  const plan: RequestHandler<
    Record<string, string>,
    unknown,
    { message?: unknown },
    Record<string, unknown>,
    AuthLocals
  > = async (request, response) => {
    if (Object.keys(request.body ?? {}).some((name) => name !== "message"))
      throw new RequestError(400, "Send a message and optional image.");
    const raw: unknown = request.body?.message ?? "";
    if (typeof raw !== "string" || [...raw].length > 2000 || raw.includes("\0"))
      throw new RequestError(
        400,
        "Enter a message of up to 2,000 characters.",
        "message",
      );
    const message = raw.trim();
    if (!message && !request.file)
      throw new RequestError(
        400,
        "Type a message or choose an image.",
        "message",
      );
    response.json(
      await service(response.locals.authUser.id, message, request.file),
    );
  };
  router.post(
    "/plan",
    requireAuthenticatedUser(verifyAccessToken),
    imageUpload("image", "image", 1),
    plan,
  );
  return router;
}
