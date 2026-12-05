import { isAxiosError } from "axios";
import { api } from "../api";
import { smartAddRequestTimeout } from "../smart-add-config";

export type BookmarkFields = {
  title: string;
  url: string;
  description: string | null;
};

type EntryMetadata = {
  id: string;
  shelfId: string;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
  category?: EntryLabel | null;
  tags?: EntryLabel[];
};

export type EntryLabel = { id: string; name: string };
export type EntryLabels = { categories: EntryLabel[]; tags: EntryLabel[] };
export type EntryFilters = { categoryId?: string; tagId?: string };

export type Bookmark = EntryMetadata &
  BookmarkFields & {
    type: "bookmark";
    hostname: string;
  };
export type NoteFields = { title: string; description: string };
export type Note = EntryMetadata & NoteFields & { type: "note" };
export const watchStatuses = {
  planned: "Plan to watch",
  watching: "Watching",
  finished: "Finished",
} as const;
export type MovieFields = {
  title: string;
  description: string | null;
  kind: "movie" | "series";
  watchStatus: keyof typeof watchStatuses;
  sourceUrl: string | null;
  posterUrl: string | null;
};
export type Movie = EntryMetadata & MovieFields & { type: "movie" };
export type PhysicalItemFields = {
  title: string;
  description: string | null;
  quantity: number;
  condition: string;
};
export type PhysicalItem = EntryMetadata &
  PhysicalItemFields & { type: "physical_item" };
export type ImageFields = { title: string; description: string | null };
export type ImageSuggestions = {
  title: string | null;
  extractedText: string | null;
  category: string | null;
  tags: string[];
  summary: string | null;
};
export type ImageDraft = ImageFields & {
  file: File;
  category: string | null;
  tags: string[];
};
export type ImageEntry = EntryMetadata &
  ImageFields & {
    type: "image";
    width: number;
    height: number;
    sizeBytes: number;
    purgePending: boolean;
  };
export type Entry = Bookmark | Note | Movie | PhysicalItem | ImageEntry;
export type EntryType = Entry["type"];
export type ShelfObject = Pick<Entry, "id" | "title" | "type" | "shelfId">;
export type EntryList = ({ shelfId: string } & EntryFilters) | { trash: true };
export type EntryPage<Item> = { items: Item[]; nextOffset: number | null };
export type EntrySearch = EntryFilters & {
  q?: string;
  cabinetId?: string;
  shelfId?: string;
  type?: EntryType;
  sort: "newest" | "oldest";
};
export type EntrySearchResult = Pick<
  Entry,
  "id" | "type" | "title" | "createdAt" | "shelfId"
> & {
  descriptionExcerpt: string | null;
  cabinetId: string;
  cabinetName: string;
  shelfName: string;
};
type FieldError = {
  message: string;
  field?:
    | keyof BookmarkFields
    | keyof MovieFields
    | keyof PhysicalItemFields
    | "category"
    | "tags"
    | "image";
};

export const maxItemQuantity = 2_147_483_647;

export function isItemQuantity(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= maxItemQuantity;
}

export function isMovieUrl(value: string) {
  try {
    if (
      !/^https:\/\/[^/?#@]+/i.test(value) ||
      /[\s\\]/u.test(value) ||
      value.length > 2048
    )
      return false;
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      url.hostname.includes(".") &&
      !url.hostname.startsWith("[") &&
      !/^(?:\d+\.){3}\d+$/.test(url.hostname) &&
      !/\.(local|localhost|internal)$/i.test(url.hostname) &&
      !url.hostname.endsWith(".") &&
      url.href.length <= 2048
    );
  } catch {
    return false;
  }
}

function checkEntry(data: Entry) {
  if (
    typeof data?.id !== "string" ||
    typeof data.shelfId !== "string" ||
    typeof data.title !== "string" ||
    (data.trashedAt !== null && typeof data.trashedAt !== "string") ||
    typeof data.createdAt !== "string" ||
    typeof data.updatedAt !== "string"
  )
    throw new Error("Invalid entry response.");
}

function readBookmark(data: Bookmark): Bookmark {
  checkEntry(data);
  const url = typeof data.url === "string" ? new URL(data.url) : null;
  if (
    data.type !== "bookmark" ||
    (data.description !== null && typeof data.description !== "string") ||
    !url ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new Error("Invalid bookmark response.");
  }
  return { ...data, url: url.href, hostname: url.hostname };
}

function readNote(data: Note): Note {
  checkEntry(data);
  if (
    data.type !== "note" ||
    typeof data.description !== "string" ||
    !data.description.trim()
  ) {
    throw new Error("Invalid note response.");
  }
  return data;
}

function readMovie(data: Movie): Movie {
  checkEntry(data);
  if (
    data.type !== "movie" ||
    (data.kind !== "movie" && data.kind !== "series") ||
    !Object.hasOwn(watchStatuses, data.watchStatus) ||
    (data.description !== null && typeof data.description !== "string") ||
    [data.sourceUrl, data.posterUrl].some(
      (url) => url !== null && (typeof url !== "string" || !isMovieUrl(url)),
    )
  ) {
    throw new Error("Invalid movie response.");
  }
  return data;
}

function readPhysicalItem(data: PhysicalItem): PhysicalItem {
  checkEntry(data);
  if (
    data.type !== "physical_item" ||
    !isItemQuantity(data.quantity) ||
    typeof data.condition !== "string" ||
    !data.condition.trim() ||
    (data.description !== null && typeof data.description !== "string")
  ) {
    throw new Error("Invalid physical item response.");
  }
  return data;
}

function entryConfig(accessToken: string) {
  return {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 25000,
  };
}

function entryApi<Fields, Item extends Entry>(
  accessToken: string,
  type: Item["type"],
  parse: (data: Item) => Item,
) {
  const config = entryConfig(accessToken);
  const entryPath = (id: string) => `/entries/${encodeURIComponent(id)}`;
  const trashPath = (id: string) => `/entries/trash/${encodeURIComponent(id)}`;

  return {
    async read(id: string, signal: AbortSignal) {
      const { data } = await api.get<Item>(entryPath(id), {
        ...config,
        signal,
      });
      return parse(data);
    },
    async list(target: EntryList, offset: number, signal: AbortSignal) {
      const { data } = await api.get<EntryPage<Item>>(
        "trash" in target ? "/entries/trash" : "/entries",
        {
          ...config,
          signal,
          params: {
            offset,
            type: type === "bookmark" ? undefined : type,
            shelfId: "shelfId" in target ? target.shelfId : undefined,
            categoryId: "shelfId" in target ? target.categoryId : undefined,
            tagId: "shelfId" in target ? target.tagId : undefined,
          },
        },
      );
      if (
        !Array.isArray(data?.items) ||
        (data.nextOffset !== null &&
          (!Number.isSafeInteger(data.nextOffset) || data.nextOffset <= offset))
      ) {
        throw new Error("Invalid entry list.");
      }
      return {
        items: data.items.map(parse),
        nextOffset: data.nextOffset,
      };
    },
    async create(shelfId: string, fields: Fields) {
      const { data } = await api.post<Item>(
        "/entries",
        { ...fields, shelfId, type },
        config,
      );
      return parse(data);
    },
    async update(id: string, fields: Fields) {
      const { data } = await api.patch<Item>(entryPath(id), fields, config);
      return parse(data);
    },
    async trash(id: string) {
      await api.delete(entryPath(id), config);
    },
    async restore(id: string) {
      await api.post(`${trashPath(id)}/restore`, null, config);
    },
    async purge(id: string) {
      await api.delete(trashPath(id), { ...config, params: { confirm: true } });
    },
  };
}

export function bookmarksApi(accessToken: string) {
  return entryApi<BookmarkFields, Bookmark>(
    accessToken,
    "bookmark",
    readBookmark,
  );
}

export function notesApi(accessToken: string) {
  return entryApi<NoteFields, Note>(accessToken, "note", readNote);
}

export function moviesApi(accessToken: string) {
  return {
    ...entryApi<MovieFields, Movie>(accessToken, "movie", readMovie),
    async findPoster(sourceUrl: string) {
      const { data } = await api.post<{ posterUrl: string | null }>(
        "/entries/movie-preview",
        { sourceUrl },
        entryConfig(accessToken),
      );
      if (data?.posterUrl === null) return null;
      if (typeof data?.posterUrl !== "string" || !isMovieUrl(data.posterUrl))
        throw new Error("Invalid poster preview.");
      return data.posterUrl;
    },
  };
}

export function physicalItemsApi(accessToken: string) {
  return entryApi<PhysicalItemFields, PhysicalItem>(
    accessToken,
    "physical_item",
    readPhysicalItem,
  );
}

function readImage(data: ImageEntry): ImageEntry {
  checkEntry(data);
  if (
    data.type !== "image" ||
    typeof data.purgePending !== "boolean" ||
    ![data.width, data.height, data.sizeBytes].every(
      (value) => Number.isSafeInteger(value) && value > 0,
    ) ||
    (data.description !== null && typeof data.description !== "string")
  ) {
    throw new Error("Invalid image entry response.");
  }
  return data;
}

export function imagesApi(accessToken: string) {
  const config = entryConfig(accessToken);
  return {
    ...entryApi<ImageFields, ImageEntry>(accessToken, "image", readImage),
    async analyze(file: File, signal: AbortSignal) {
      const body = new FormData();
      body.set("image", file);
      const { data } = await api.post<{ suggestions: ImageSuggestions | null }>(
        "/entries/image/analyze",
        body,
        { ...config, signal, timeout: smartAddRequestTimeout },
      );
      const result = data?.suggestions;
      if (result === null) return null;
      if (
        !result ||
        ![
          result.title,
          result.extractedText,
          result.category,
          result.summary,
        ].every((value) => value === null || typeof value === "string") ||
        !Array.isArray(result.tags) ||
        !result.tags.every((tag) => typeof tag === "string")
      ) {
        throw new Error("Invalid image analysis response.");
      }
      return result;
    },
    async create(
      shelfId: string,
      { file, title, description, category, tags }: ImageDraft,
    ) {
      const body = new FormData();
      body.set("image", file);
      body.set("shelfId", shelfId);
      body.set("title", title);
      if (description) body.set("description", description);
      if (category || tags.length)
        body.set("classification", JSON.stringify({ category, tags }));
      const { data } = await api.post<ImageEntry>(
        "/entries/image",
        body,
        config,
      );
      return readImage(data);
    },
    async view(id: string, signal: AbortSignal) {
      const { data } = await api.get<{ imageUrl: string }>(
        `/entries/${encodeURIComponent(id)}/image`,
        { ...config, signal },
      );
      if (
        typeof data?.imageUrl !== "string" ||
        URL.parse(data.imageUrl)?.protocol !== "https:"
      )
        throw new Error("Invalid image URL.");
      return data.imageUrl;
    },
  };
}

export function entryOrganizationApi(accessToken: string) {
  const config = entryConfig(accessToken);
  const path = (id: string) => `/entries/${encodeURIComponent(id)}`;
  return {
    async search(filters: EntrySearch, offset: number, signal: AbortSignal) {
      const { data } = await api.get<EntryPage<EntrySearchResult>>(
        "/entries/search",
        { ...config, signal, params: { ...filters, offset } },
      );
      if (
        !Array.isArray(data?.items) ||
        (data.nextOffset !== null &&
          (!Number.isSafeInteger(data.nextOffset) || data.nextOffset <= offset))
      ) {
        throw new Error("Invalid search results.");
      }
      for (const item of data.items) {
        if (
          !item ||
          ![
            item.id,
            item.title,
            item.createdAt,
            item.cabinetId,
            item.cabinetName,
            item.shelfId,
            item.shelfName,
          ].every((value) => typeof value === "string") ||
          !["bookmark", "note", "movie", "physical_item", "image"].includes(
            item.type,
          ) ||
          (item.descriptionExcerpt !== null &&
            typeof item.descriptionExcerpt !== "string")
        ) {
          throw new Error("Invalid search result.");
        }
      }
      return data;
    },
    async shelfObjects(shelfId: string, signal: AbortSignal) {
      const { data } = await api.get<ShelfObject[]>(
        `/shelves/${encodeURIComponent(shelfId)}/objects`,
        { ...config, signal },
      );
      if (!Array.isArray(data) || data.length > 4)
        throw new Error("Invalid shelf preview.");
      return data;
    },
    async labels(signal: AbortSignal) {
      const { data } = await api.get<EntryLabels>("/entries/classification", {
        ...config,
        signal,
      });
      if (!Array.isArray(data?.categories) || !Array.isArray(data?.tags))
        throw new Error("Invalid entry labels.");
      return data;
    },
    async classify(id: string, category: string | null, tags: string[]) {
      await api.patch(`${path(id)}/classification`, { category, tags }, config);
    },
    async move(id: string, shelfId: string) {
      await api.post(`${path(id)}/move`, { shelfId }, config);
    },
  };
}

export function entryError(error: unknown, fallback: string): FieldError {
  if (
    !isAxiosError<{ error?: { message?: unknown; field?: unknown } }>(error)
  ) {
    return { message: fallback };
  }
  const status = error.response?.status;
  if (status === 401 || status === 403) {
    return { message: "Sign in again to access your entries." };
  }
  if (
    status !== 400 &&
    status !== 404 &&
    status !== 409 &&
    status !== 413 &&
    status !== 415 &&
    status !== 503 &&
    status !== 504
  ) {
    return { message: fallback };
  }
  const { message, field } = error.response?.data?.error ?? {};
  return {
    message: typeof message === "string" ? message : fallback,
    field:
      field === "title" ||
      field === "url" ||
      field === "description" ||
      field === "kind" ||
      field === "watchStatus" ||
      field === "sourceUrl" ||
      field === "posterUrl" ||
      field === "quantity" ||
      field === "condition" ||
      field === "category" ||
      field === "tags" ||
      field === "image"
        ? field
        : undefined,
  };
}
