import type { RequestHandler } from "express";
import type { AuthLocals } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import { normalizeImage } from "../../media/normalize-image.js";
import type { ProfileService } from "./profile.service.js";

type ProfileHandler = RequestHandler<
  Record<string, string>,
  unknown,
  unknown,
  unknown,
  AuthLocals
>;

function validateDisplayName(body: unknown) {
  if (
    !body ||
    typeof body !== "object" ||
    Object.keys(body).length !== 1 ||
    !("displayName" in body)
  ) {
    throw new RequestError(400, "Send only the displayName field.");
  }
  if (body.displayName === null) return null;
  if (typeof body.displayName === "string") {
    const name = body.displayName.trim();
    if (name && [...name].length <= 50) return name;
  }
  throw new RequestError(
    400,
    "Enter a display name of 1 to 50 characters or clear it.",
  );
}

export function profileController(service: ProfileService) {
  const read: ProfileHandler = async (_request, response) => {
    response.json(await service.read(response.locals));
  };
  const saveName: ProfileHandler = async (request, response) => {
    if (!request.is("application/json")) {
      throw new RequestError(415, "Send an application/json request.");
    }
    const name = validateDisplayName(request.body);
    response.json(await service.saveName(response.locals, name));
  };
  const uploadAvatar: ProfileHandler = async (request, response) => {
    if (!request.file) throw new RequestError(400, "Choose an avatar image.");
    const image = await normalizeImage(request.file, 512);
    response.json(await service.uploadAvatar(response.locals, image));
  };
  const clearAvatar: ProfileHandler = async (_request, response) => {
    await service.clearAvatar(response.locals);
    response.status(204).end();
  };
  return { read, saveName, uploadAvatar, clearAvatar };
}
