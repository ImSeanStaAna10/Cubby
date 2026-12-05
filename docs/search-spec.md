# Module 6 Search

Approved for implementation.

## Scope and acceptance criteria

- A signed-in user can search all five entry types across their cabinets. A case-insensitive partial match on either the title or the description returns the entry once. A fixture with a title-only match, a description-only match, and a nonmatch verifies the rule. Leading and trailing whitespace is trimmed, `%` and `_` are literal, and a blank query browses the collection.
- Cabinet, shelf, category, tag, and entry type each narrow the results. Select one value per filter. All selected filters apply together with the search text. Changing the cabinet clears a shelf selection from the previous cabinet.
- Only active entries in the signed-in user's active cabinets appear. Trashing an entry or cabinet hides its results. Restoring makes eligible entries searchable again. Another user's IDs yield no results, including cabinet or shelf names.
- Sort by **Newest** (default) or **Oldest**, using creation time and entry ID to break ties. With a fixed collection, paging returns every match once. Changing the query, filters, or sort returns to page one.
- Results show title, a description excerpt where available, entry type, and cabinet/shelf location. Selecting a result opens its entry on the correct shelf. Loading, no-results, and retry states preserve the controls. Search, filters, sorting, results, and pagination work with keyboard input and at mobile widths.

## API and data

- Add authenticated `GET /api/entries/search` with optional `q`, `cabinetId`, `shelfId`, `categoryId`, `tagId`, `type`, `sort`, `limit`, and `offset`. Allow up to 160 characters of trimmed query text. Default to 30 results, allow up to 100, and return `{ items, nextOffset }`. Each summary includes the fields above and entry, cabinet, and shelf IDs. Return `400` for invalid parameters, `401` without a valid session, and `200` with an empty page for valid requests with no matches.
- Use the existing Entry → Shelf → Cabinet relations, labels, and ownership indexes. Check the query plan with representative data and add an index migration if measured results justify it.

## Tasks, dependencies, and checks

- **Backend first.** Reuse the Express auth and pagination validation. Implement owner-scoped matching in the Entries module, document the response in OpenAPI and the API guide, and verify with Vitest on PostgreSQL and a signed-in Postman request. Cover literal matching, all filter combinations, cross-account isolation, Trash and restore, sort ties, and the last page.
- **Frontend after backend review.** Add **Search** to signed-in navigation with a compact result list and collapsible mobile filters. Reuse cabinet, shelf, and classification endpoints, Axios, account/session-scoped TanStack Query, and the existing cabinet entry link. Refresh affected search results after entry or cabinet mutations. Verify desktop and narrow mobile flows with Playwright, including keyboard navigation, paging, opening a result, and retry.
