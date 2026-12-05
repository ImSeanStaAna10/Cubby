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
import type {
  Entry,
  EntryList,
  EntryPage,
  EntrySearch,
  EntryType,
} from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";

export function useEntryScope() {
  const { session, revision } = useAuth();
  if (!session) throw new Error("Entries require a verified session.");

  const scopeKey = ["entries", session.user.id, revision] as const;
  return {
    accessToken: session.access_token,
    scopeKey,
    searchKey: [...scopeKey, "search"] as const,
    analyticsKey: [...scopeKey, "analytics"] as const,
  };
}

function useEntryAccess<Type extends EntryType, Client>(
  type: Type,
  makeClient: (token: string) => Client,
) {
  const { accessToken, scopeKey, searchKey, analyticsKey } = useEntryScope();
  const typeKey = [...scopeKey, type] as const;
  return {
    client: makeClient(accessToken),
    type,
    scopeKey,
    searchKey,
    analyticsKey,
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

type EntryListAccess<Item extends Entry> = {
  type: Item["type"];
  shelfKey: (shelfId: string) => readonly unknown[];
  trashKey: readonly unknown[];
  client: {
    read(id: string, signal: AbortSignal): Promise<Item>;
    list(
      target: EntryList,
      offset: number,
      signal: AbortSignal,
    ): Promise<EntryPage<Item>>;
  };
};

function useEntryList<Item extends Entry>(
  target: EntryList,
  { client, type, shelfKey, trashKey }: EntryListAccess<Item>,
) {
  const context = useContext(ShelfEntryContext);
  const filters = context?.filters;
  const isShelf = "shelfId" in target;
  const request = isShelf ? { ...target, ...filters } : target;
  const queryKey = isShelf
    ? [
        ...shelfKey(target.shelfId),
        filters?.categoryId ?? null,
        filters?.tagId ?? null,
      ]
    : trashKey;
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => client.list(request, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ nextOffset }) => nextOffset,
    ...browsingCache,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const linkedId =
    isShelf && context?.linkedEntry?.type === type
      ? context.linkedEntry.id
      : undefined;
  const needsLinkedItem = Boolean(
    linkedId &&
    query.isSuccess &&
    !filters?.categoryId &&
    !filters?.tagId &&
    !items.some(({ id }) => id === linkedId),
  );
  const linked = useQuery({
    ...browsingCache,
    queryKey: [...queryKey, "linked", linkedId],
    enabled: needsLinkedItem,
    queryFn: async ({ signal }) => {
      if (!isShelf || !linkedId) throw new Error("Choose a shelf entry.");
      const item = await client.read(linkedId, signal);
      if (item.id !== linkedId || item.shelfId !== target.shelfId)
        throw new Error("This entry is no longer on this shelf.");
      return item;
    },
  });
  return {
    ...query,
    items:
      needsLinkedItem && linked.isSuccess ? [linked.data, ...items] : items,
    linkedState:
      needsLinkedItem && linked.isPending
        ? { kind: "loading" as const }
        : needsLinkedItem && linked.isError
          ? { kind: "error" as const, retry: () => void linked.refetch() }
          : undefined,
  };
}

export function useEntryOrganization() {
  const { accessToken, scopeKey, searchKey } = useEntryScope();
  return {
    scopeKey,
    client: entryOrganizationApi(accessToken),
    labelsKey: [...scopeKey, "labels"] as const,
    searchKey,
  };
}

export function useEntrySearch(filters: EntrySearch, offset: number) {
  const { client, searchKey } = useEntryOrganization();
  return useQuery({
    ...browsingCache,
    queryKey: [...searchKey, filters, offset],
    queryFn: ({ signal }) => client.search(filters, offset, signal),
  });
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
