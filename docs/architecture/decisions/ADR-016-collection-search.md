# ADR-016 Collection search

Collection search uses `GET /api/entries/search` with the same account verification and offset pagination as the shelf lists. The query filters through the owning cabinet and returns a compact summary with the IDs and names needed to open the matching entry. Sorting by creation time and entry ID gives stable pages for a fixed collection.

PostgreSQL searches for a literal, case-insensitive substring in the title or description. The existing shelf and Trash index scoped entry reads to the owner's shelves in a local test with 32,500 entries across 101 accounts. PostgreSQL reported 1.9–2.4 ms execution for first-page browse, match, and no-match queries with 2,500 entries in the tested account. The backend reuses the existing schema and indexes.

The signed-in Search screen loads on demand. Search pages use the account and session-scoped TanStack Query cache and refresh after relevant writes. The submitted query, filters, sort, and page offsets live in the browser history entry for the same account, so Back restores the search without adding private search text to the URL. Result links share Cubby Bot's cabinet entry route. When the linked item is outside a loaded shelf page, the shelf uses the existing entry detail endpoint to show and focus that item.

[Search spec](../../search-spec.md) · [API contract](../../api-overview.md#collection-search)
