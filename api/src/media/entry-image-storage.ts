import { RequestError } from "../middleware/errors.js";
import type { PrivateImageStorageFactory } from "./private-image-storage.js";

export function requireEntryImageStorage(
  makeStorage: PrivateImageStorageFactory | undefined,
  token: string,
) {
  if (!makeStorage)
    throw new RequestError(503, "Image storage is unavailable. Try again.");
  return makeStorage(token);
}
