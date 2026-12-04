import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { useAuth } from "../auth/session-context";
import { browsingCache } from "../browsing-cache";
import {
  bookmarksApi,
  entryOrganizationApi,
  imagesApi,
  moviesApi,
  notesApi,
  physicalItemsApi,
} from "./entries-api";
import type { EntryList, EntryPage, EntryType } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";

function useEntryAccess<Client>(
  type: EntryType,
  makeClient: (token: string) => Client,
) {
  const { session, revision } = useAuth();
  if (!session) throw new Error("Entries require a verified session.");

  const scopeKey = ["entries", session.user.id, revision] as const;
  const typeKey = [...scopeKey, type] as const;
  return {
    client: makeClient(session.access_token),
    scopeKey,
    shelfKey: (shelfId: string) => [...typeKey, "shelf", shelfId] as const,
    shelfObjectsKey: (shelfId: string) =>
      [...scopeKey, "objects", shelfId] as const,
    trashKey: [...typeKey, "trash"] as const,
  };
}

export function useBookmarkAccess() {
  return useEntryAccess("bookmark", bookmarksApi);
}

export function useNoteAccess() {
  return useEntryAccess("note", notesApi);
}

export function useMovieAccess() {
  return useEntryAccess("movie", moviesApi);
}

export function usePhysicalItemAccess() {
  return useEntryAccess("physical_item", physicalItemsApi);
}

export function useImageAccess() {
  return useEntryAccess("image", imagesApi);
}

type EntryListAccess<Item> = Pick<
  ReturnType<typeof useNoteAccess>,
  "shelfKey" | "trashKey"
> & {
  client: {
    list(
      target: EntryList,
      offset: number,
      signal: AbortSignal,
    ): Promise<EntryPage<Item>>;
  };
};

function useEntryList<Item>(
  target: EntryList,
  { client, shelfKey, trashKey }: EntryListAccess<Item>,
) {
  const filters = useContext(ShelfEntryContext)?.filters;
  const request = "shelfId" in target ? { ...target, ...filters } : target;
  const queryKey =
    "shelfId" in target
      ? [
          ...shelfKey(target.shelfId),
          filters?.categoryId ?? null,
          filters?.tagId ?? null,
        ]
      : trashKey;
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => client.list(request, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ nextOffset }) => nextOffset,
    ...browsingCache,
  });
}

export function useEntryOrganization() {
  const { session, revision } = useAuth();
  if (!session)
    throw new Error("Entry organization requires a verified session.");
  const scopeKey = ["entries", session.user.id, revision] as const;
  return {
    scopeKey,
    client: entryOrganizationApi(session.access_token),
    labelsKey: [...scopeKey, "labels"] as const,
  };
}

export function useEntryLabels(enabled: boolean) {
  const { client, labelsKey } = useEntryOrganization();
  return useQuery({
    queryKey: labelsKey,
    queryFn: ({ signal }) => client.labels(signal),
    ...browsingCache,
    enabled,
  });
}

export function useShelfObjects(shelfId: string) {
  const { client, scopeKey } = useEntryOrganization();
  return useQuery({
    queryKey: [...scopeKey, "objects", shelfId],
    queryFn: ({ signal }) => client.shelfObjects(shelfId, signal),
    ...browsingCache,
  });
}

export function useBookmarkList(target: EntryList) {
  return useEntryList(target, useBookmarkAccess());
}

export function useNoteList(target: EntryList) {
  return useEntryList(target, useNoteAccess());
}

export function useMovieList(target: EntryList) {
  return useEntryList(target, useMovieAccess());
}

export function usePhysicalItemList(target: EntryList) {
  return useEntryList(target, usePhysicalItemAccess());
}

export function useImageList(target: EntryList) {
  return useEntryList(target, useImageAccess());
}
