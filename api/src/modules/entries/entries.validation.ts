import { RequestError } from "../../middleware/errors.js";
import { readId, readPage } from "../cabinets/cabinets.validation.js";
import type { BookmarkFields } from "./entries.service.js";

const updateFields = ["title", "url", "description"];
const createFields = ["shelfId", "type", ...updateFields];

function readBody(body: unknown, allowedFields: string[]) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestError(400, "Send a JSON object.");
  }
  const input = body as Record<string, unknown>;
  const fields = Object.keys(input);
  if (
    !fields.length ||
    fields.some((field) => !allowedFields.includes(field))
  ) {
    throw new RequestError(
      400,
      `Allowed fields are ${allowedFields.join(", ")}.`,
    );
  }
  return input;
}

function readTitle(value: unknown) {
  if (typeof value === "string") {
    const title = value.trim();
    if (title && !title.includes("\0") && [...title].length <= 160)
      return title;
  }
  throw new RequestError(400, "Enter a title of 1 to 160 characters.", "title");
}

function readDescription(value: unknown) {
  if (value === null) return null;
  if (typeof value === "string") {
    const description = value.trim();
    if (!description.includes("\0") && [...description].length <= 2000) {
      return description || null;
    }
  }
  throw new RequestError(
    400,
    "Enter a description of up to 2000 characters.",
    "description",
  );
}

function readBookmarkUrl(value: unknown) {
  if (
    typeof value === "string" &&
    value.length <= 2048 &&
    !/[\s\\\p{Cc}\p{Cf}]/u.test(value)
  ) {
    const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1];
    const url = authority && !authority.includes("@") ? URL.parse(value) : null;
    if (url && url.href.length <= 2048) return url.href;
  }
  throw new RequestError(
    400,
    "Enter a complete HTTP or HTTPS URL of up to 2048 characters without credentials.",
    "url",
  );
}

export function readEntryList(query: Record<string, unknown>) {
  const { shelfId, ...page } = query;
  return { shelfId: readId(shelfId), page: readPage(page) };
}

export function readNewEntry(body: unknown) {
  const { shelfId, type, title, url, description } = readBody(
    body,
    createFields,
  );
  if (type !== "bookmark") {
    throw new RequestError(400, "Choose bookmark as the entry type.", "type");
  }
  return {
    shelfId: readId(shelfId),
    fields: {
      title: readTitle(title),
      url: readBookmarkUrl(url),
      description:
        description === undefined ? null : readDescription(description),
    },
  };
}

export function readEntryUpdate(body: unknown) {
  const input = readBody(body, updateFields);
  const fields: Partial<BookmarkFields> = {};
  if (Object.hasOwn(input, "title")) fields.title = readTitle(input.title);
  if (Object.hasOwn(input, "url")) fields.url = readBookmarkUrl(input.url);
  if (Object.hasOwn(input, "description")) {
    fields.description = readDescription(input.description);
  }
  return fields;
}
