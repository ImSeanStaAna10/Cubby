import sharp from "sharp";
import { RequestError } from "../middleware/errors.js";

export const maxImageBytes = 5 * 1024 * 1024;

function hasImageSignature(bytes: Buffer, mime: string) {
  switch (mime) {
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    case "image/png":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "image/webp":
      return (
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
      );
    default:
      return false;
  }
}

export async function normalizeImage(
  file: Express.Multer.File,
  maxDimension: number,
) {
  if (file.buffer.length > maxImageBytes) {
    throw new RequestError(413, "Choose an image that is 5 MiB or smaller.");
  }
  if (!hasImageSignature(file.buffer, file.mimetype)) {
    throw new RequestError(415, "Choose a valid JPEG, PNG, or WebP image.");
  }

  try {
    return await sharp(file.buffer, { limitInputPixels: 50_000_000 })
      .autoOrient()
      .resize(maxDimension, maxDimension, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw new RequestError(
      415,
      "The image could not be read. Choose another image.",
    );
  }
}
