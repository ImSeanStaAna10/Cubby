import { json, Router } from "express";
import type { RequestHandler } from "express";
import { imageUpload } from "../../media/image-upload.js";
import { requireAuthenticatedUser } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import type { VerifyAccessToken } from "../auth/auth.service.js";
import { entryController } from "./entries.controller.js";
import type { EntryService } from "./entries.service.js";

const requireJson: RequestHandler = (request, _response, next) => {
  if (!request.is("application/json")) {
    throw new RequestError(415, "Send an application/json request.");
  }
  next();
};
const jsonFields = [requireJson, json({ limit: "48kb" })];

export function entryRoutes(
  service: EntryService,
  verifyAccessToken: VerifyAccessToken,
) {
  const router = Router();
  const controller = entryController(service);
  router.use(requireAuthenticatedUser(verifyAccessToken));
  router.get("/", controller.list);
  router.post("/", ...jsonFields, controller.create);
  router.post(
    "/image",
    imageUpload("image", "image", 4),
    controller.createImage,
  );
  router.post("/movie-preview", ...jsonFields, controller.moviePreview);
  router.get("/classification", controller.listLabels);
  router.get("/trash", controller.listTrash);
  router.post("/trash/:entryId/restore", controller.restore);
  router.delete("/trash/:entryId", controller.removePermanently);
  router.get("/:entryId", controller.read);
  router.get("/:entryId/image", controller.readImage);
  router.patch("/:entryId/classification", ...jsonFields, controller.classify);
  router.post("/:entryId/move", ...jsonFields, controller.move);
  router.patch("/:entryId", ...jsonFields, controller.update);
  router.delete("/:entryId", controller.trash);
  return router;
}
