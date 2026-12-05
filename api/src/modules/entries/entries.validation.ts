import type { EntryType } from "../../generated/prisma/client.js";
import { RequestError } from "../../middleware/errors.js";
import { readId, readPage } from "../cabinets/cabinets.validation.js";
import type {
  EntrySearch,
  EntryUpdate,
  NewEntryFields,
} from "./entries.service.js";
import type { EntryClassification } from "./entries.organization.js";
import { movieHttpsUrl } from "./movie-url.js";

const entryFields = ["title", "description"];
const createFields = ["shelfId", "type", ...entryFields, "classification"];
const movieFields = ["kind", "watchStatus", "sourceUrl", "posterUrl"];
const physicalItemFields = ["quantity", "condition"];
const detailFields: Record<EntryType, string[]> = {
  bookmark: ["url"],
  note: ["url"],
  movie: movieFields,
  physical_item: physicalItemFields,
  image: [],
};

function readQuantity(value: unknown) {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 2_147_483_647
  ) {
    return value;
  }
  throw new RequestError(
    400,
    "Enter a whole quantity from 1 to 2147483647.",
    "quantity",
  );
}

function readCondition(value: unknown) {
  if (typeof value === "string") {
    const condition = value.trim();
    if (condition && !condition.includes("\0") && [...condition].length <= 80)
      return condition;
  }
  throw new RequestError(
    400,
    "Enter a condition of 1 to 80 characters.",
    "condition",
  );
}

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
  if (
    value === "bookmark" ||
    value === "note" ||
    value === "movie" ||
    value === "physical_item" ||
    value === "image"
  )
    return value;
  throw new RequestError(
    400,
    "Choose bookmark, note, movie, physical_item, or image as the entry type.",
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
  const { shelfId, categoryId, tagId, ...options } = query;
  return {
    shelfId: readId(shelfId),
    filters: {
      categoryId: categoryId === undefined ? undefined : readId(categoryId),
      tagId: tagId === undefined ? undefined : readId(tagId),
    },
    ...readEntryPage(options),
  };
}

function readOptionalId(value: unknown) {
  return value === undefined ? undefined : readId(value);
}

export function readEntrySearch(query: Record<string, unknown>): EntrySearch {
  const {
    q = "",
    cabinetId,
    shelfId,
    categoryId,
    tagId,
    type,
    sort = "newest",
    ...pagination
  } = query;
  const text = typeof q === "string" ? q.trim() : undefined;
  if (text === undefined || text.includes("\0") || [...text].length > 160) {
    throw new RequestError(400, "Enter up to 160 search characters.", "q");
  }
  if (sort !== "newest" && sort !== "oldest") {
    throw new RequestError(400, "Choose newest or oldest.", "sort");
  }
  return {
    text,
    cabinetId: readOptionalId(cabinetId),
    shelfId: readOptionalId(shelfId),
    categoryId: readOptionalId(categoryId),
    tagId: readOptionalId(tagId),
    type: type === undefined ? undefined : readEntryType(type),
    sort,
    page: readPage(pagination),
  };
}

function readEntryLabel(value: unknown, field: "category" | "tags") {
  if (typeof value === "string") {
    const label = value.trim().normalize("NFC");
    if (label && [...label].length <= 40 && !/[\p{Cc},]/u.test(label))
      return label;
  }
  throw new RequestError(
    400,
    "Enter a label of 1 to 40 characters without commas.",
    field,
  );
}

export function readEntryClassification(body: unknown): EntryClassification {
  const { category, tags } = readBody(body, ["category", "tags"]);
  if (!Array.isArray(tags) || tags.length > 12) {
    throw new RequestError(400, "Choose up to 12 tags.", "tags");
  }
  return {
    category: category === null ? null : readEntryLabel(category, "category"),
    tags: tags.map((tag) => readEntryLabel(tag, "tags")),
  };
}

export function readEntryDestination(body: unknown) {
  return readId(readBody(body, ["shelfId"]).shelfId);
}

export function readNewImageEntry(body: unknown) {
  const input = readBody(body, ["shelfId", ...entryFields, "classification"]);
  let classification: EntryClassification | undefined;
  if (input.classification !== undefined) {
    let value: unknown;
    try {
      if (typeof input.classification !== "string") throw new Error();
      value = JSON.parse(input.classification);
    } catch {
      throw new RequestError(
        400,
        "Send classification as JSON.",
        "classification",
      );
    }
    classification = readEntryClassification(value);
  }
  return {
    shelfId: readId(input.shelfId),
    title: readTitle(input.title),
    description:
      input.description === undefined
        ? null
        : readDescription(input.description),
    classification,
  };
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
  classification?: EntryClassification;
} {
  const input = readBody(body, [
    ...createFields,
    "url",
    ...movieFields,
    ...physicalItemFields,
  ]);
  const type = readEntryType(input.type);
  if (type === "image") {
    throw new RequestError(
      415,
      "Upload an image at /api/entries/image.",
      "image",
    );
  }
  readBody(input, [...createFields, ...detailFields[type]]);
  const shelfId = readId(input.shelfId);
  const title = readTitle(input.title);
  const classification = Object.hasOwn(input, "classification")
    ? readEntryClassification(input.classification)
    : undefined;
  const placement = { shelfId, classification };
  if (type === "note") {
    checkNoteFields(input);
    return {
      ...placement,
      fields: { type, title, description: readNoteBody(input.description) },
    };
  }
  const description =
    input.description === undefined ? null : readDescription(input.description);
  if (type === "physical_item") {
    return {
      ...placement,
      fields: {
        type,
        title,
        description,
        physicalItem: {
          quantity: readQuantity(input.quantity),
          condition: readCondition(input.condition),
        },
      },
    };
  }
  if (type === "movie") {
    return {
      ...placement,
      fields: {
        type,
        title,
        description,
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
  return {
    ...placement,
    fields: {
      type,
      title,
      url: readBookmarkUrl(input.url),
      description,
    },
  };
}

export function readEntryUpdate(body: unknown, type: EntryType): EntryUpdate {
  const input = readBody(body, [...entryFields, ...detailFields[type]]);
  if (type === "note") checkNoteFields(input);
  const fields: EntryUpdate = {};
  if (type === "physical_item") {
    const physicalItem: NonNullable<EntryUpdate["physicalItem"]> = {};
    if (Object.hasOwn(input, "quantity"))
      physicalItem.quantity = readQuantity(input.quantity);
    if (Object.hasOwn(input, "condition"))
      physicalItem.condition = readCondition(input.condition);
    if (
      physicalItem.quantity !== undefined ||
      physicalItem.condition !== undefined
    )
      fields.physicalItem = physicalItem;
  }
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
