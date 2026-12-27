import type { InfiniteData } from "@tanstack/react-query";

type Page<Item> = { items: Item[]; nextOffset: number | null };
export type PagedList<Item> = InfiniteData<Page<Item>>;

/** Changes the items on each cached page and keeps the paging details. */
export function mapPages<Item>(
  { pages, pageParams }: PagedList<Item>,
  change: (items: Item[], page: number) => Item[],
): PagedList<Item> {
  return {
    pageParams,
    pages: pages.map((page, index) => ({
      ...page,
      items: change(page.items, index),
    })),
  };
}

export function withoutItem<Item extends { id: string }>(
  list: PagedList<Item> | undefined,
  id: string,
) {
  return (
    list && mapPages(list, (items) => items.filter((item) => item.id !== id))
  );
}
