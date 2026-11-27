# Module 3 bookmark slice

Implemented in the API and web app. Follows the [Cabinets and Shelves spec](cabinets-and-shelves-spec.md) and covers the bookmark portion of [Entries](acceptance-criteria.md#entries).

## Scope and acceptance criteria

- Opening a shelf reveals its saved bookmark cards. A card shows the title, optional description, and destination host. **Open link** opens the destination in a new tab. A shelf with zero bookmarks shows an empty state with **Add link**.
- **Add link** takes a title, an absolute HTTP(S) URL, and an optional description. The user can edit these values after saving. Reloading shows the saved values and cards inside the same shelf. Invalid input keeps the form values and gives a field-level error.
- Signed-out requests return `401`. A foreign shelf or entry ID returns `404` for reads and writes.
- Moving a bookmark to Trash hides it from its shelf. Restore returns it to its original shelf and permanent deletion requires confirmation. While a cabinet is trashed, its entry records are grouped with the cabinet. Restoring the cabinet keeps each bookmark's previous Trash state. Permanently deleting the cabinet removes all of its bookmarks.
- Deleting a shelf with any active or trashed bookmark returns `409` and preserves the shelf and bookmarks.

## Data and tasks

- **Backend first.** Add owner-scoped entry and bookmark records using the existing shelf relationship. Provide an active shelf list, detail, create, edit, and the individual Trash lifecycle. Validate URLs at the API boundary and derive the visible host from the stored URL. Verify persistence, invalid inputs, ownership, and Trash states with Vitest. [API contract](api-overview.md#bookmarks-and-entry-trash) · [ERD](database/erd.md)
- **Frontend.** The selected shelf shows saved link cards beside the cabinet on desktop and in a bottom sheet on mobile. The Add link and Edit link forms preserve input after validation errors. The shared Trash page shows individually trashed bookmarks with Restore and Delete permanently actions. Verify persistence, keyboard focus, and new-tab navigation on desktop and mobile.

This slice uses the user's title and description. Page metadata, inferred summaries, other entry types, classification, and moving entries between shelves belong to later slices.
