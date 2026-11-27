import { RequestError } from "../../middleware/errors.js";
import type { CabinetFields, CabinetPage } from "./cabinets.service.js";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const color = /^#[0-9a-f]{6}$/i;
const icon = /^[a-z][a-z0-9-]{0,31}$/;
const requiredCabinetKeys = ["name", "color", "icon"];
const cabinetKeys = [...requiredCabinetKeys, "finish", "stickers"];
const stickerSlots = new Set([
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
]);
const stickerNames = new Set([
  "star",
  "heart",
  "flower",
  "sparkle",
  "moon",
  "cherry",
  "cat",
  "rainbow",
]);

function readObject(body: unknown, fields: string[]) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestError(400, "Send a JSON object.");
  }
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0 || keys.some((key) => !fields.includes(key))) {
    throw new RequestError(400, `Allowed fields are ${fields.join(", ")}.`);
  }
  return record;
}

function readName(value: unknown) {
  if (typeof value === "string") {
    const name = value.trim();
    if (name && !name.includes("\0") && [...name].length <= 80) return name;
  }
  throw new RequestError(400, "Enter a name of 1 to 80 characters.");
}

export function readId(value: unknown) {
  if (typeof value !== "string" || !uuid.test(value)) {
    throw new RequestError(400, "Enter a valid UUID.");
  }
  return value.toLowerCase();
}

function readStickers(value: unknown) {
  if (!Array.isArray(value) || value.length > stickerSlots.size) {
    throw new RequestError(400, "Choose at most four cabinet stickers.");
  }
  const occupied = new Set<string>();
  return value.map((item: unknown) => {
    const { slot, sticker } = readObject(item, ["slot", "sticker"]);
    if (
      typeof slot !== "string" ||
      !stickerSlots.has(slot) ||
      typeof sticker !== "string" ||
      !stickerNames.has(sticker)
    ) {
      throw new RequestError(
        400,
        "Choose a supported sticker and cabinet position.",
      );
    }
    if (occupied.has(slot)) {
      throw new RequestError(400, "Use one sticker per cabinet position.");
    }
    occupied.add(slot);
    return { slot, sticker };
  });
}

export function readCabinetFields(body: unknown, required: true): CabinetFields;
export function readCabinetFields(
  body: unknown,
  required: false,
): Partial<CabinetFields>;
export function readCabinetFields(
  body: unknown,
  required: boolean,
): Partial<CabinetFields> {
  const input = readObject(body, cabinetKeys);
  if (
    required &&
    requiredCabinetKeys.some((key) => !Object.hasOwn(input, key))
  ) {
    throw new RequestError(400, "Send a name, color, and icon.");
  }
  const fields: Partial<CabinetFields> = {};
  if (Object.hasOwn(input, "name")) fields.name = readName(input.name);
  if (Object.hasOwn(input, "color")) {
    if (typeof input.color !== "string" || !color.test(input.color)) {
      throw new RequestError(400, "Enter a color in #RRGGBB format.");
    }
    fields.color = input.color.toLowerCase();
  }
  if (Object.hasOwn(input, "icon")) {
    if (typeof input.icon !== "string" || !icon.test(input.icon)) {
      throw new RequestError(
        400,
        "Use a lowercase icon name with up to 32 letters, digits, or hyphens.",
      );
    }
    fields.icon = input.icon;
  }
  if (Object.hasOwn(input, "finish")) {
    if (
      input.finish !== "painted" &&
      input.finish !== "woodgrain" &&
      input.finish !== "checker"
    ) {
      throw new RequestError(
        400,
        "Choose painted, woodgrain, or checker for the cabinet finish.",
      );
    }
    fields.finish = input.finish;
  }
  if (Object.hasOwn(input, "stickers"))
    fields.stickers = readStickers(input.stickers);
  return fields;
}

export function readShelfName(body: unknown) {
  return readName(readObject(body, ["name"]).name);
}

export function readShelfOrder(body: unknown) {
  const { shelfIds } = readObject(body, ["shelfIds"]);
  if (!Array.isArray(shelfIds))
    throw new RequestError(400, "Send an array of shelf IDs.");
  const ids = shelfIds.map(readId);
  if (new Set(ids).size !== ids.length) {
    throw new RequestError(400, "Send each shelf ID only once.");
  }
  return ids;
}

function readInteger(
  value: unknown,
  minimum: number,
  maximum: number,
  label: string,
) {
  const number =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    throw new RequestError(
      400,
      `${label} must be an integer from ${minimum} to ${maximum}.`,
    );
  }
  return number;
}

export function readPage(query: Record<string, unknown>): CabinetPage {
  if (Object.keys(query).some((key) => key !== "limit" && key !== "offset")) {
    throw new RequestError(
      400,
      "Allowed query parameters are limit and offset.",
    );
  }
  return {
    limit: readInteger(query.limit ?? "30", 1, 100, "Limit"),
    offset: readInteger(query.offset ?? "0", 0, 2147483647, "Offset"),
  };
}
