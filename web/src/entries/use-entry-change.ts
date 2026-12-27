import { useQueryClient } from "@tanstack/react-query";
import { useContext } from "react";
import { mapPages, withoutItem } from "../paged-list";
import type { PagedList } from "../paged-list";
import type { Entry } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";

type EntryKeys = {
  shelfKey: (shelfId: string) => readonly unknown[];
  shelfObjectsKey: (shelfId: string) => readonly unknown[];
  trashKey: readonly unknown[];
  searchKey: readonly unknown[];
  analyticsKey: readonly unknown[];
};

/**
 * Shows a change on its shelf as soon as the API confirms it. The shelf and
 * the other lists it affects then refresh in the background.
 */
export function useEntryChange<Item extends Entry>(
  shelfId: string,
  { shelfKey, shelfObjectsKey, trashKey, searchKey, analyticsKey }: EntryKeys,
) {
  const cache = useQueryClient();
  const forgetEntry = useContext(ShelfEntryContext)?.forgetEntry;

  return async (saved: Item | null, previous?: Item) => {
    const listKey = shelfKey(shelfId);
    // A list requested before the change must not replace it.
    await cache.cancelQueries({ queryKey: listKey });

    if (saved && !previous) {
      // Adding an entry opens the unfiltered list, newest first.
      cache.setQueryData<PagedList<Item>>(
        [...listKey, null, null],
        (list) =>
          list &&
          mapPages(list, (items, page) => (page ? items : [saved, ...items])),
      );
    } else if (previous) {
      cache.setQueriesData<PagedList<Item> | Item>(
        { queryKey: listKey },
        (cached) => {
          if (!cached) return cached;
          // An entry opened from a link beyond the first page is cached alone.
          if (!("pages" in cached))
            return saved?.id === cached.id ? saved : cached;
          return saved
            ? mapPages(cached, (items) =>
                items.map((item) => (item.id === saved.id ? saved : item)),
              )
            : withoutItem(cached, previous.id);
        },
      );
      if (!saved) forgetEntry?.(previous.id);
    }

    for (const queryKey of [
      listKey,
      shelfObjectsKey(shelfId),
      searchKey,
      analyticsKey,
      trashKey,
    ])
      void cache.invalidateQueries({ queryKey });
  };
}
