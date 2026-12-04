import { Router, json } from "express";
import type { RequestHandler } from "express";
import { imageUpload } from "../../media/image-upload.js";
import { requireAuthenticatedUser } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import type { VerifyAccessToken } from "../auth/auth.service.js";
import { cabinetController } from "./cabinets.controller.js";
import type { CabinetService } from "./cabinets.service.js";

const requireJson: RequestHandler = (request, _response, next) => {
  if (!request.is("application/json")) {
    throw new RequestError(415, "Send an application/json request.");
  }
  next();
};
const jsonFields = [requireJson, json({ limit: "2kb" })];
const jsonOrder = json({ limit: "1mb" });

export function cabinetRoutes(
  service: CabinetService,
  verifyAccessToken: VerifyAccessToken,
) {
  const router = Router();
  const controller = cabinetController(service);
  router.use(requireAuthenticatedUser(verifyAccessToken));
  router.get("/", controller.listActive);
  router.post("/", ...jsonFields, controller.create);
  router.get("/trash", controller.listTrash);
  router.post("/trash/:cabinetId/restore", controller.restore);
  router.delete("/trash/:cabinetId", controller.removePermanently);
  router.get("/:cabinetId", controller.read);
  router.patch("/:cabinetId", ...jsonFields, controller.update);
  router.delete("/:cabinetId", controller.trash);
  router.get("/:cabinetId/photo", controller.readPhoto);
  router.put(
    "/:cabinetId/photo",
    imageUpload("photo", "cabinet photo"),
    controller.uploadPhoto,
  );
  router.delete("/:cabinetId/photo", controller.clearPhoto);
  router.get("/:cabinetId/shelves", controller.listShelves);
  router.post("/:cabinetId/shelves", ...jsonFields, controller.createShelf);
  router.put(
    "/:cabinetId/shelves/order",
    requireJson,
    jsonOrder,
    controller.reorderShelves,
  );
  return router;
}

export function shelfRoutes(
  service: CabinetService,
  verifyAccessToken: VerifyAccessToken,
) {
  const router = Router();
  const controller = cabinetController(service);
  router.use(requireAuthenticatedUser(verifyAccessToken));
  router.get("/:shelfId/objects", controller.listShelfObjects);
  router.patch("/:shelfId", ...jsonFields, controller.renameShelf);
  router.delete("/:shelfId", controller.removeShelf);
  return router;
}
