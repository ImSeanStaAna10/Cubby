import type { RequestHandler } from "express";
import multer from "multer";
import { RequestError } from "../middleware/errors.js";
import { maxImageBytes } from "./normalize-image.js";

export function imageUpload(
  field: string,
  label: string,
  fields = 0,
): RequestHandler {
  const parse = multer({
    limits: {
      fileSize: maxImageBytes + 1,
      files: 1,
      fields,
      parts: fields + 2,
      fieldSize: 8192,
    },
  }).single(field);

  return (request, response, next) => {
    if (!request.is("multipart/form-data")) {
      throw new RequestError(415, `Send a multipart form with one ${label}.`);
    }
    parse(request, response, (error: unknown) => {
      if (!error) {
        next();
        return;
      }
      next(
        error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
          ? new RequestError(413, "Choose an image that is 5 MiB or smaller.")
          : new RequestError(400, `Send one ${label} in the ${field} field.`),
      );
    });
  };
}
