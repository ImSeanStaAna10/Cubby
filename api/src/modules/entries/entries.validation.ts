import type { EntryType } from "../../generated/prisma/client.js";
import { RequestError } from "../../middleware/errors.js";
import { readId, readPage } from "../cabinets/cabinets.validation.js";
import type { EntryUpdate, NewEntryFields } from "./entries.service.js";
import { movieHttpsUrl } from "./movie-url.js";

const updateFields = ["title", "url", "description"];
const createFields = ["shelfId", "type", ...updateFields];
const movieFields = ["kind", "watchStatus", "sourceUrl", "posterUrl"];

export function readMoviePreview(body: unknown) {
  const { sourceUrl } = readBody(body, ["sourceUrl"]);
  return readMovieUrl(sourceUrl, "sourceUrl");
}

function readMovieKind(value: unknown) {
  if (value === "movie" || value === "series") return value;
  throw new RequestError(400, "Choose Movie or Series.", "kind");
}

function readWatchStatus(value: unknown) {
  if (value === "planned" || value === "watching" || value === "finished")
    return value;
  throw new RequestError(400, "Choose a watch status.", "watchStatus");
}

function readMovieUrl(value: unknown, field: "sourceUrl" | "posterUrl") {
  const url = movieHttpsUrl(value);
  if (url) return url;
  throw new RequestError(
    400,
    "Enter a public HTTPS URL of up to 2048 characters.",
    field,
  );
}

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

function readNoteBody(value: unknown) {
  if (
    typeof value === "string" &&
    value.trim() &&
    !value.includes("\0") &&
    [...value].length <= 2000
  )
    return value;
  throw new RequestError(
    400,
    "Enter a note of 1 to 2000 characters.",
    "description",
  );
}

function readEntryType(value: unknown): EntryType {
  if (value === "bookmark" || value === "note" || value === "movie")
    return value;
  throw new RequestError(
    400,
    "Choose bookmark, note, or movie as the entry type.",
    "type",
  );
}

function checkNoteFields(input: Record<string, unknown>) {
  if (Object.hasOwn(input, "url")) {
    throw new RequestError(400, "A note uses a title and text.", "url");
  }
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
  const { shelfId, ...options } = query;
  return { shelfId: readId(shelfId), ...readEntryPage(options) };
}

export function readEntryPage({
  type = "bookmark",
  ...page
}: Record<string, unknown>) {
  return { type: readEntryType(type), page: readPage(page) };
}

export function readNewEntry(body: unknown): {
  shelfId: string;
  fields: NewEntryFields;
} {
  const input = readBody(body, [...createFields, ...movieFields]);
  const type = readEntryType(input.type);
  if (type !== "movie") readBody(input, createFields);
  const shelfId = readId(input.shelfId);
  const title = readTitle(input.title);
  if (type === "movie") {
    readBody(input, [
      "shelfId",
      "type",
      "title",
      "description",
      ...movieFields,
    ]);
    return {
      shelfId,
      fields: {
        type,
        title,
        description:
          input.description === undefined
            ? null
            : readDescription(input.description),
        movie: {
          kind: readMovieKind(input.kind),
          watchStatus: readWatchStatus(input.watchStatus),
          sourceUrl:
            input.sourceUrl == null
              ? null
              : readMovieUrl(input.sourceUrl, "sourceUrl").href,
          posterUrl:
            input.posterUrl == null
              ? null
              : readMovieUrl(input.posterUrl, "posterUrl").href,
        },
      },
    };
  }
  if (type === "note") {
    checkNoteFields(input);
    return {
      shelfId,
      fields: { type, title, description: readNoteBody(input.description) },
    };
  }
  return {
    shelfId,
    fields: {
      type,
      title,
      url: readBookmarkUrl(input.url),
      description:
        input.description === undefined
          ? null
          : readDescription(input.description),
    },
  };
}

export function readEntryUpdate(body: unknown, type: EntryType): EntryUpdate {
  const input = readBody(
    body,
    type === "movie" ? ["title", "description", ...movieFields] : updateFields,
  );
  if (type === "note") checkNoteFields(input);
  const fields: EntryUpdate = {};
  if (
    type === "movie" &&
    movieFields.some((field) => Object.hasOwn(input, field))
  ) {
    const movie: NonNullable<EntryUpdate["movie"]> = {};
    if (Object.hasOwn(input, "kind")) movie.kind = readMovieKind(input.kind);
    if (Object.hasOwn(input, "watchStatus"))
      movie.watchStatus = readWatchStatus(input.watchStatus);
    for (const field of ["sourceUrl", "posterUrl"] as const) {
      if (Object.hasOwn(input, field))
        movie[field] =
          input[field] === null ? null : readMovieUrl(input[field], field).href;
    }
    fields.movie = movie;
  }
  if (Object.hasOwn(input, "title")) fields.title = readTitle(input.title);
  if (Object.hasOwn(input, "url")) fields.url = readBookmarkUrl(input.url);
  if (Object.hasOwn(input, "description")) {
    fields.description =
      type === "note"
        ? readNoteBody(input.description)
        : readDescription(input.description);
  }
  return fields;
}
