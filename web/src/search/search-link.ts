import type { EntrySearch, EntryType } from "../entries/entries-api";
import { entryTypes } from "../entries/entry-type-info";

type SearchLinkFilters = Pick<EntrySearch, "type" | "categoryId">;
const categoryIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function collectionSearchLink({
  type,
  categoryId,
}: SearchLinkFilters = {}) {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (categoryId) params.set("categoryId", categoryId);
  return params.size ? "/search?" + params : "/search";
}

export function readCollectionSearchLink(search: string): EntrySearch {
  const params = new URLSearchParams(search);
  const type = params.get("type");
  const categoryId = params.get("categoryId");
  return {
    sort: "newest",
    ...(type && Object.hasOwn(entryTypes, type) && { type: type as EntryType }),
    ...(categoryId && categoryIdPattern.test(categoryId) && { categoryId }),
  };
}
