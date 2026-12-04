import { isAxiosError } from "axios";
import { api } from "../api";
import { smartAddRequestTimeout } from "../smart-add-config";
import { entryOrganizationApi, imagesApi } from "../entries/entries-api";
import type { Entry, EntryType, MovieFields } from "../entries/entries-api";

const actions = [
  "draft",
  "find",
  "move",
  "rename",
  "label",
  "trash",
  "restore",
  "clarify",
] as const;
export const entryNames: Record<EntryType, string> = {
  bookmark: "Bookmark",
  note: "Note",
  movie: "Watchlist entry",
  physical_item: "Physical item",
  image: "Image",
};

export type CubbyShelf = {
  id: string;
  name: string;
  cabinet: { id: string; name: string };
};
export type CubbyEntry = {
  id: string;
  title: string;
  type: EntryType;
  shelf: CubbyShelf;
};
export type CubbyPlan = {
  action: (typeof actions)[number];
  entryType: EntryType | null;
  entryQuery: string | null;
  cabinet: string | null;
  shelf: string | null;
  title: string | null;
  description: string | null;
  category: string | null;
  tags: string[];
  quantity: number | null;
  condition: string | null;
  kind: MovieFields["kind"] | null;
  watchStatus: MovieFields["watchStatus"] | null;
  question: string | null;
  url: string | null;
};
export type BotReply = {
  plan: CubbyPlan | null;
  entries: CubbyEntry[];
  shelves: CubbyShelf[];
};
export type Labels = { category: string | null; tags: string[] };
export type DraftFields = {
  type: EntryType;
  title: string;
  description: string;
  url: string;
  quantity: string;
  condition: string;
  kind: MovieFields["kind"];
  watchStatus: MovieFields["watchStatus"];
};

export type BotChange =
  | {
      action: "draft";
      shelf: CubbyShelf;
      fields: DraftFields;
      labels: Labels;
      file: File | null;
    }
  | { action: "move"; entry: CubbyEntry; shelf: CubbyShelf }
  | { action: "rename"; entry: CubbyEntry; title: string }
  | { action: "label"; entry: CubbyEntry; labels: Labels }
  | { action: "trash" | "restore"; entry: CubbyEntry };

export function checkedLabels(category: string, tags: string): Labels {
  const unique = new Map<string, string>();
  for (const tag of tags
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean))
    if (!unique.has(tag.toLowerCase())) unique.set(tag.toLowerCase(), tag);

  const names = [...unique.values()];
  if (category.includes(","))
    throw new Error("Enter one category without commas.");
  if (names.length > 12 || names.some((name) => [...name].length > 40))
    throw new Error(
      "Enter up to 12 tags, with 40 characters or fewer per tag.",
    );
  return { category: category.trim() || null, tags: names };
}

function validShelf(shelf: CubbyShelf) {
  return (
    typeof shelf?.id === "string" &&
    typeof shelf.name === "string" &&
    typeof shelf.cabinet?.id === "string" &&
    typeof shelf.cabinet.name === "string"
  );
}

export function cubbyApi(token: string) {
  const config = {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 25_000,
  };
  const organization = entryOrganizationApi(token);
  const path = (id: string) => `/entries/${encodeURIComponent(id)}`;
  return {
    async plan(message: string, file: File | null, signal: AbortSignal) {
      const form = new FormData();
      if (message) form.set("message", message);
      if (file) form.set("image", file);
      const { data } = await api.post<BotReply>("/cubby/plan", form, {
        ...config,
        signal,
        timeout: smartAddRequestTimeout,
      });
      if (
        !Array.isArray(data?.entries) ||
        !Array.isArray(data?.shelves) ||
        !data.shelves.every(validShelf) ||
        !data.entries.every(
          (entry) =>
            typeof entry?.id === "string" &&
            typeof entry.title === "string" &&
            Object.hasOwn(entryNames, entry.type) &&
            validShelf(entry.shelf),
        ) ||
        (data.plan !== null &&
          (!data.plan ||
            !actions.includes(data.plan.action) ||
            !Array.isArray(data.plan.tags) ||
            !data.plan.tags.every((tag) => typeof tag === "string") ||
            (data.plan.entryType !== null &&
              !Object.hasOwn(entryNames, data.plan.entryType))))
      )
        throw new Error("Cubby sent an unreadable reply. Try again.");
      return data;
    },
    async labels(entryId: string, signal: AbortSignal): Promise<Labels> {
      const { data } = await api.get<Entry>(path(entryId), {
        ...config,
        signal,
      });
      return {
        category: data.category?.name ?? null,
        tags: data.tags?.map(({ name }) => name) ?? [],
      };
    },
    async apply(change: BotChange) {
      switch (change.action) {
        case "draft": {
          const { fields, labels, shelf, file } = change;
          const { type, title } = fields;
          const description =
            type === "note"
              ? fields.description
              : fields.description.trim() || null;
          if (type === "image") {
            if (!file) throw new Error("Attach the image you want to save.");
            await imagesApi(token).create(shelf.id, {
              file,
              title,
              description,
              ...labels,
            });
            return;
          }
          const details =
            type === "bookmark"
              ? { url: fields.url.trim() }
              : type === "movie"
                ? {
                    kind: fields.kind,
                    watchStatus: fields.watchStatus,
                    sourceUrl: fields.url.trim() || null,
                  }
                : type === "physical_item"
                  ? {
                      quantity: Number(fields.quantity),
                      condition: fields.condition,
                    }
                  : {};
          await api.post(
            "/entries",
            {
              shelfId: shelf.id,
              type,
              title,
              description,
              classification: labels,
              ...details,
            },
            config,
          );
          return;
        }
        case "move":
          return organization.move(change.entry.id, change.shelf.id);
        case "rename":
          await api.patch(
            path(change.entry.id),
            { title: change.title },
            config,
          );
          return;
        case "label":
          return organization.classify(
            change.entry.id,
            change.labels.category,
            change.labels.tags,
          );
        case "trash":
          await api.delete(path(change.entry.id), config);
          return;
        case "restore":
          await api.post(
            `/entries/trash/${encodeURIComponent(change.entry.id)}/restore`,
            null,
            config,
          );
      }
    },
  };
}

export function cubbyError(error: unknown, fallback: string) {
  if (!isAxiosError<{ error?: { message?: string } }>(error))
    return error instanceof Error ? error.message : fallback;
  const status = error.response?.status;
  if (status === 401 || status === 403)
    return "Sign in again to use Cubby Bot.";
  return error.response?.data?.error?.message ?? fallback;
}
