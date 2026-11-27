import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/session-context";
import { bookmarksApi } from "./bookmarks-api";
import type { BookmarkList } from "./bookmarks-api";

export function useBookmarkAccess() {
  const { session, revision } = useAuth();
  if (!session) throw new Error("Bookmarks require a verified session.");

  const scopeKey = ["entries", session.user.id, revision] as const;
  return {
    client: bookmarksApi(session.access_token),
    scopeKey,
    shelfKey: (shelfId: string) => [...scopeKey, "shelf", shelfId] as const,
    trashKey: [...scopeKey, "trash"] as const,
  };
}

export function useBookmarkList(target: BookmarkList) {
  const { client, shelfKey, trashKey } = useBookmarkAccess();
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
