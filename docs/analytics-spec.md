# Module 7 Analytics

Approved for implementation.

## Scope and acceptance criteria

- The signed-in Dashboard shows exact totals for active cabinets, shelves in those cabinets, and saved entries across all five types. An empty shelf counts as a shelf. A physical-item entry counts once regardless of its saved quantity.
- Entry-type counts and category counts each add up to the entry total. The category chart includes an **Uncategorized** group when applicable. Each chart shows readable labels and counts in light and dark modes without relying on color alone.
- **Recently added** shows up to five active entries. Order by creation time, newest first, with entry ID to break ties. Each result shows its title, type, and cabinet/shelf location and opens the saved entry on its shelf. Editing or restoring an entry preserves its original creation time.
- The Dashboard opens on Cubby's illustrated cottage. Its front door opens the cabinet gallery. The totals and chart links lead to the cabinets or Search, and choosing an entry type or named category opens Search with that filter applied. Search shows the active filter and keeps it after reload.
- An entry in Trash is excluded. Trashing a cabinet excludes that cabinet and its shelves and entries. Restoring the cabinet brings back its active descendants. A second account sees only its own totals and recent entries.
- Create, move, recategorize, Trash, and restore changes appear when the Dashboard is revisited. A new account shows zero totals and an empty state. A failed summary request shows a retry control while cabinet browsing remains available.

## API and data

- Add authenticated `GET /api/analytics/summary` returning `{ totals, byType, byCategory, recentEntries }` from one consistent database snapshot. `totals` contains cabinet, shelf, and entry counts. `byType` includes all five entry types, including zeros. `byCategory` contains IDs, display names, and counts for populated categories, using a null ID for **Uncategorized**. Each recent entry includes `id`, `title`, `type`, `createdAt`, `cabinetId`, `cabinetName`, `shelfId`, and `shelfName`.
- Derive ownership from the verified session and reuse the existing Cabinet, Shelf, Entry, and EntryCategory relations. The current schema supports this design. Measure query performance before proposing an index migration.

## Tasks, dependencies, and checks

- **Backend first.** Reuse Supabase bearer authentication. Add owner-scoped PostgreSQL aggregations and the bounded recent list. Document the endpoint in OpenAPI and the API guide. Use Vitest fixtures and a signed-in Postman request to verify zero data, exact totals, category changes, stable ordering, account isolation, and Trash and restore.
- **Frontend after backend review.** Add compact totals, recent links, and labeled charts below **Your cabinets**. Reuse Axios, account/session-scoped TanStack Query, and shared cabinet entry links. Invalidate the summary after relevant mutations. Verify loading, empty, retry, keyboard access, and desktop and narrow-mobile layouts with Playwright.

A later Cubby Bot update can reuse the same owner-scoped counts to answer collection-total questions.
