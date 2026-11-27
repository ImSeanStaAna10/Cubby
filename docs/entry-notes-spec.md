# Module 3 Notes

Draft for review. Builds on the [bookmark slice](entry-bookmarks-spec.md) and the existing cabinet, shelf, and Trash flows.

## Scope and acceptance criteria

- An owner can add a note to an active shelf with a title of 1 to 160 characters and a plain-text body of 1 to 2,000 characters. Multiline text keeps its line breaks. A note appears beside bookmarks in its shelf and can be reopened to read its full body.
- Editing the title or body persists after reload. A missing or oversized field identifies the input that needs correction, keeps the draft, and preserves the last saved note.
- Moving a note to Trash hides it from the shelf. Restore returns it to the same shelf with its title and body. Permanent deletion requires confirmation. Cabinet Trash groups the note with its cabinet and preserves the note's individual Trash state.
- An owner can only access their own active shelves and notes. Foreign IDs return `404` and signed-out requests return `401`. A shelf with an active or trashed note counts as occupied.

## API and data

- Add `note` to `EntryType`. Reuse `Entry.title` and `Entry.description` for the note's title and body. A note belongs to one shelf and needs no type-specific detail row.
- Use the existing entry routes. Create uses `type: "note"`, and updates accept `title` and `description`. Active and Trash lists accept `type=note` while default requests keep returning bookmarks. Entry detail and mutation responses identify the saved type.

## Tasks and checks

- **Backend first.** Add the enum migration, note validators, and owner-scoped CRUD and Trash handlers. Update the ERD and OpenAPI. Run Vitest on PostgreSQL for persistence, field errors, private-resource access, and Trash states. Verify the existing bookmark contract during backend review.
- **Frontend after backend review.** Add **Add note** to the selected shelf, a reading and editing view, and notes in shared Trash. Reuse the shelf panel, mobile bottom sheet, scoped queries, and keyboard controls. Run Playwright on desktop and mobile for add, edit, reload, move to Trash, restore, and confirmed deletion.

Categories, tags, moves between shelves, movies and series, and physical items are separate slices. Images and AI Smart Add follow the [module roadmap](module-roadmap.md).
