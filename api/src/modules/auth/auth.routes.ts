import { Router } from "express";
import { requireAuthenticatedUser } from "../../middleware/auth.js";
import { getCurrentUser } from "./auth.controller.js";
import type { VerifyAccessToken } from "./auth.service.js";

export function authRoutes(verifyAccessToken: VerifyAccessToken) {
  const router = Router();
  router.get(
    "/me",
    requireAuthenticatedUser(verifyAccessToken),
    getCurrentUser,
  );
  return router;
}
