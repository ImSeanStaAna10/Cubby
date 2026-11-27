import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/session-context";
import {
  bookmarksApi,
  moviesApi,
  notesApi,
  physicalItemsApi,
} from "./entries-api";
import type { EntryList, EntryPage, EntryType } from "./entries-api";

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
  return useInfiniteQuery({
    queryKey: "shelfId" in target ? shelfKey(target.shelfId) : trashKey,
    queryFn: ({ pageParam, signal }) => client.list(target, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ nextOffset }) => nextOffset,
    staleTime: 30_000,
    gcTime: 120_000,
    retry: false,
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
