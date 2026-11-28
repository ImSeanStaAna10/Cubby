# Module 4 Images

## Scope and acceptance criteria

- A signed-in owner can choose one JPEG, PNG, or WebP file up to 5 MiB from **Add Anything → Image**. Supported phones offer camera capture. A valid choice shows a preview before save. An invalid file shows the reason and allows another choice while preserving the metadata draft.
- The owner can save an image entry to an active shelf with a title and optional description, category, and tags. The Images filter shows it after reload. The owner can reopen the image, edit the title or description, and use the existing label and shelf controls.
- The API validates decoded file content and stores an auto-oriented WebP up to 2,048 pixels per side in private Supabase Storage. PostgreSQL records the object reference, dimensions, and encoded byte count. Only the owner can retrieve an active image through a five-minute signed URL.
- Entry and cabinet Trash preserve images for restore. Confirmed permanent deletion removes associated images. If cleanup fails, the item remains in Trash and the owner can retry deletion. A deletion already in progress cannot be restored.

## API, data, and tasks

- Add `image` to the entry type and one `Attachment` per image entry. Use `POST /api/entries/image` with multipart `image`, `shelfId`, `title`, and optional `description` and JSON `classification`. Use `GET /api/entries/:entryId/image` for the signed URL. Listing, metadata edits, filters, move, and Trash use the existing entry routes.
- Backend provisions owner policies for the `entry-images` bucket, normalizes uploads, saves metadata and labels together, and integrates retryable cleanup with entry and cabinet Trash.
- Frontend integrates file and camera inputs, a replaceable preview, inline errors, an image viewer, and the shared entry and Trash controls. AI analysis is covered in Module 5.
- Dependencies are the existing Supabase authentication, private Storage, and cabinet and shelf ownership. Apply the additive Prisma migration and Storage policies before the production release.
- Verify validation, cross-account denial, reload, Trash and restore, cleanup retries, and the mobile and desktop flows.
