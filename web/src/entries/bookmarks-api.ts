import { isAxiosError } from "axios";
import { api } from "../api";

export type BookmarkFields = {
  title: string;
  url: string;
  description: string | null;
};

export type Bookmark = BookmarkFields & {
  id: string;
  shelfId: string;
  type: "bookmark";
  hostname: string;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BookmarkList = { shelfId: string } | { trash: true };
type BookmarkPage = { items: Bookmark[]; nextOffset: number | null };
type FieldError = { message: string; field?: keyof BookmarkFields };

function readBookmark(data: Bookmark): Bookmark {
  const url = typeof data?.url === "string" ? new URL(data.url) : null;
  if (
    data?.type !== "bookmark" ||
    typeof data.id !== "string" ||
    typeof data.shelfId !== "string" ||
    typeof data.title !== "string" ||
    (data.description !== null && typeof data.description !== "string") ||
    (data.trashedAt !== null && typeof data.trashedAt !== "string") ||
    typeof data.createdAt !== "string" ||
    typeof data.updatedAt !== "string" ||
    !url ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new Error("Invalid bookmark response.");
  }
  return { ...data, url: url.href, hostname: url.hostname };
}

export function bookmarksApi(accessToken: string) {
  const config = {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 25000,
  };
  const entryPath = (id: string) => `/entries/${encodeURIComponent(id)}`;
  const trashPath = (id: string) => `/entries/trash/${encodeURIComponent(id)}`;

  return {
    async list(target: BookmarkList, offset: number, signal: AbortSignal) {
      const { data } = await api.get<BookmarkPage>(
        "trash" in target ? "/entries/trash" : "/entries",
        {
          ...config,
          signal,
          params:
            "shelfId" in target
              ? { shelfId: target.shelfId, offset }
              : { offset },
        },
      );
      if (
        !Array.isArray(data?.items) ||
        (data.nextOffset !== null &&
          (!Number.isSafeInteger(data.nextOffset) || data.nextOffset <= offset))
      ) {
        throw new Error("Invalid bookmark list.");
      }
      return {
        items: data.items.map(readBookmark),
        nextOffset: data.nextOffset,
      };
    },
    async create(shelfId: string, fields: BookmarkFields) {
      const { data } = await api.post<Bookmark>(
        "/entries",
        { ...fields, shelfId, type: "bookmark" },
        config,
      );
      return readBookmark(data);
    },
    async update(id: string, fields: BookmarkFields) {
      const { data } = await api.patch<Bookmark>(entryPath(id), fields, config);
      return readBookmark(data);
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

export function bookmarkError(error: unknown, fallback: string): FieldError {
  if (
    !isAxiosError<{ error?: { message?: unknown; field?: unknown } }>(error)
  ) {
    return { message: fallback };
  }
  const status = error.response?.status;
  if (status === 401 || status === 403) {
    return { message: "Sign in again to access your bookmarks." };
  }
  if (status !== 400 && status !== 404 && status !== 409) {
    return { message: fallback };
  }
  const { message, field } = error.response?.data?.error ?? {};
  return {
    message: typeof message === "string" ? message : fallback,
    field:
      field === "title" || field === "url" || field === "description"
        ? field
        : undefined,
  };
}
