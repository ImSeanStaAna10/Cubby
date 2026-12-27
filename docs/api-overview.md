# API Overview — Draft

The frontend uses Supabase Auth for sign-in and the Express API for Cubby data. FastAPI remains an internal AI service boundary.

## Foundation health check

`GET /api/health` runs `SELECT 1` through Prisma. It returns `200` with `{"status":"ok"}` when PostgreSQL responds and `503` with `{"status":"unavailable"}` when the connectivity check fails. Both responses use `Cache-Control: no-store`. See the [OpenAPI contract](openapi.yaml).

To run the API locally, use Node.js 24 or newer. In `api/`, run `npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL` to a PostgreSQL database you can access. Then run `npm run build` and `npm start`. The default URL is `http://localhost:3000/api/health`.

From `api/`, set `TEST_DATABASE_URL` in the shell or `api/.env` to a disposable PostgreSQL database. Apply migrations with `npx prisma migrate deploy` using that same database as `DATABASE_URL`, then run `npm test`. The command builds the API and runs the Vitest suite, which covers environment validation, Supabase bearer authentication, and HTTP health checks with real PostgreSQL connectivity and a simulated outage. To run only environment validation, use `npm test -- test/env.test.js`.

## Current account

`GET /api/auth/me` takes a Supabase access token in the `Authorization: Bearer <access_token>` header. It returns `200` with `{"id":"<user-id>","email":"<email>"}` for a confirmed, non-anonymous account. Missing, invalid, or expired tokens return `401`. Ineligible accounts return `403`. Supabase Auth outages or unavailable configuration return `503`. Every authenticated route reuses a confirmed token for up to 30 seconds, so a token can keep working briefly after sign-out. See the [OpenAPI contract](openapi.yaml).

To enable the route locally, set `SUPABASE_URL` to your HTTPS project URL and `SUPABASE_PUBLISHABLE_KEY` to its `sb_publishable_` key in `api/.env`. Set both together. With both omitted, the API starts in health-only mode for authentication purposes and `/api/health` remains available.

In Postman, send `GET http://localhost:3000/api/auth/me` with **Bearer Token** set to the access token from the Supabase login response.

## Profile Personalization

All profile requests use **Bearer Token** with the Supabase access token from sign-in. The API derives the owner from the token. [OpenAPI contract](openapi.yaml)

| Method | Path | Postman body | Success |
| --- | --- | --- | --- |
| GET | `/api/profile` | None | `200` with `displayName` and `avatarUrl`. Either may be `null`. |
| PATCH | `/api/profile` | Raw JSON `{"displayName":"Sean"}`. Use `null` to clear the name. | `200` with the saved `displayName`. |
| PUT | `/api/profile/avatar` | Form-data with one File field named `avatar`. | `200` with a five-minute `avatarUrl`. |
| DELETE | `/api/profile/avatar` | None | `204`. |

For hosted development, use Prisma's direct or session-pooler connection on port 5432 as `DATABASE_URL` when applying the migration with `npx prisma migrate deploy`. In Supabase Storage, create a private `profile-avatars` bucket restricted to `image/webp` and 5 MiB. Apply the [owner policies](../api/supabase/profile-avatar-policies.sql) using your project's SQL Editor. The API validates JPEG, PNG, and WebP uploads up to 5 MiB and normalizes them to WebP at up to 512 pixels per side. [Prisma with Supabase](https://supabase.com/docs/guides/database/prisma) · [Storage buckets](https://supabase.com/docs/guides/storage/buckets/creating-buckets)

In Postman, save a name and avatar with one account. Check that another account sees its own profile and that the signed-out request returns `401`. Try replacing the first avatar with an invalid image, then read the profile again to check that its saved image still opens.

## Cabinets, shelves, and Trash

Use **Bearer Token** with a Supabase access token for each request. The API derives ownership from that token. An unavailable resource returns `404`, including a cabinet or shelf owned by another account or accessed through a route for the wrong Trash state. [OpenAPI contract](openapi.yaml)

| Method | Path | Input | Success |
| --- | --- | --- | --- |
| GET | `/api/cabinets` | Optional `limit` and `offset` | `200` with `{items, nextOffset}` for active cabinets. |
| POST | `/api/cabinets` | `{"name":"Books","color":"#eb843d","icon":"book"}` | `201` with the saved cabinet. |
| GET | `/api/cabinets/:cabinetId` | UUID in the path | `200` with the active cabinet. |
| PATCH | `/api/cabinets/:cabinetId` | Any subset of `name`, `color`, `icon`, `finish`, and `stickers` with at least one field | `200` with the updated cabinet. |
| GET | `/api/cabinets/:cabinetId/photo` | UUID in the path | `200` with a five-minute `photoUrl` or `null`. |
| PUT | `/api/cabinets/:cabinetId/photo` | Form-data with one File field named `photo` | `200` with the saved `photoUrl`. |
| DELETE | `/api/cabinets/:cabinetId/photo` | UUID in the path | `204` after clearing the framed photo. |
| DELETE | `/api/cabinets/:cabinetId` | UUID in the path | `204` after moving the cabinet and its shelves to Trash. |
| GET | `/api/cabinets/trash` | Optional `limit` and `offset` | `200` with `{items, nextOffset}` for trashed cabinets. |
| POST | `/api/cabinets/trash/:cabinetId/restore` | UUID in the path | `200` with the restored cabinet. |
| DELETE | `/api/cabinets/trash/:cabinetId?confirm=true` | Explicit confirmation in the query | `204` after permanent deletion of the cabinet and its shelves. |
| GET | `/api/cabinets/:cabinetId/shelves` | UUID in the path | `200` with all shelves in saved order. |
| POST | `/api/cabinets/:cabinetId/shelves` | `{"name":"Favorites"}` | `201` with the new shelf at the end of the list. |
| GET | `/api/shelves/:shelfId/objects` | UUID in the path | `200` with up to four active entry summaries for the cabinet illustration. |
| PATCH | `/api/shelves/:shelfId` | `{"name":"Read next"}` | `200` with the renamed shelf. |
| DELETE | `/api/shelves/:shelfId` | UUID in the path | `204` after deleting an empty shelf. `409` if it contains an active or trashed entry. |
| PUT | `/api/cabinets/:cabinetId/shelves/order` | `{"shelfIds":["<second-shelf-uuid>","<first-shelf-uuid>"]}` | `200` with shelves in saved order. |

Use raw JSON for requests with a body. Cabinet and shelf names are trimmed and must have 1–80 characters. Cabinet colors use `#RRGGBB` and icon names use lowercase letters, digits, and hyphens, starting with a letter. Cabinet lists default to 30 items per page and accept up to 100. `nextOffset: null` means the list is complete. Shelf ordering takes every shelf ID in the cabinet exactly once. A duplicate ID returns `400`. A missing or foreign ID returns `409` and preserves the saved order.

Create and update accept a finish of `painted`, `woodgrain`, or `checker` and an array of up to four sticker placements such as `[{"slot":"top-left","sticker":"star"}]`. Each slot can appear once. The photo route accepts JPEG, PNG, and WebP up to 5 MiB and stores normalized WebP in private Supabase Storage. Apply the [cabinet photo provisioning SQL](../api/supabase/cabinet-photo-policies.sql) to the hosted Supabase project alongside the decoration migration. Photos stay linked in Trash and are available again after restore. [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)

For a hosted Postman smoke test, apply the reviewed migration through the session pooler as described above. As Account A, create a cabinet, add two shelves, reorder them, move the cabinet to Trash, and restore it. Check the shelf order after restore. As Account B, check that the cabinet is absent from both lists and direct access returns `404`. Use a disposable cabinet for the permanent-delete test.

## Bookmarks and entry Trash

Use **Bearer Token** with the Supabase access token. Requests with a body use raw JSON. The API checks ownership through the shelf and cabinet and returns `404` for a valid ID unavailable to the caller. [OpenAPI contract](openapi.yaml)

| Method | Path | Input | Success |
| --- | --- | --- | --- |
| GET | `/api/entries` | `shelfId` and optional `type`, `limit`, and `offset` | `200` with `{items, nextOffset}` for active entries of the requested type in the shelf. |
| POST | `/api/entries` | `shelfId`, `type`, `title`, and the fields for that type | `201` with the saved entry. |
| GET | `/api/entries/:entryId` | UUID in the path | `200` with the active entry. |
| PATCH | `/api/entries/:entryId` | At least one editable field for the saved type | `200` with the updated entry. |
| DELETE | `/api/entries/:entryId` | UUID in the path | `204` after moving the entry to Trash. |
| GET | `/api/entries/trash` | Optional `type`, `limit`, and `offset` | `200` with `{items, nextOffset}` for individually trashed entries of the requested type in active cabinets. |
| POST | `/api/entries/trash/:entryId/restore` | UUID in the path | `200` with the entry restored to its original shelf. |
| DELETE | `/api/entries/trash/:entryId?confirm=true` | Explicit confirmation in the query | `204` after permanently deleting the trashed entry. |

All entry types include `id`, `shelfId`, `type`, `title`, `description`, `trashedAt`, `createdAt`, and `updatedAt`. Titles are trimmed and require 1 to 160 characters. Field validation returns `400` with `error.message` and, when applicable, `error.field`.

Both lists accept `type=bookmark`, `type=note`, `type=movie`, or `type=physical_item` and default to `bookmark`. Active entries are newest first by creation time. Trash entries are newest first by their Trash timestamp. Lists default to 30 items and accept up to 100. `nextOffset: null` means the list is complete. Trashing a cabinet hides its entries from both lists. Restoring the cabinet reveals its active and individually trashed entries in their respective lists.

### Bookmarks

Send `type: "bookmark"` and `url` to create a bookmark. The optional description is trimmed and can have up to 2,000 characters. Send `null` or a blank description to clear it. URLs must use HTTP or HTTPS and fit within 2,048 characters. Raw whitespace, credentials, control characters, and backslashes are rejected. The response includes the normalized `url` and its derived `hostname`.

Example bookmark body for Postman is `{"shelfId":"<shelf-uuid>","type":"bookmark","title":"Reading list","url":"https://example.com/reading","description":"Links to revisit"}`.

For a Postman smoke test, use `GET /api/cabinets/:cabinetId/shelves` to get an owned shelf ID. Create a bookmark, read it by ID, edit its description, and verify the shelf list. Try an invalid URL and check for `error.field` set to `url`. Move the bookmark to Trash, check the active and Trash lists, then restore it. With a second account, verify the original shelf and bookmark IDs return `404`. Use a disposable bookmark for the permanent-delete check.

### Notes

Send `type: "note"` and a body in `description`. The body requires 1 to 2,000 Unicode code points, including any surrounding whitespace. The API preserves the submitted text and line breaks. Whitespace-only text and NUL characters return `400` with `error.field` set to `description`. A note response contains the common entry fields. Use `title` or `description` to edit a note. Sending `url` when editing a note returns `400` with `error.field` set to `url`.

In Postman, send this raw JSON to `POST /api/entries` with an owned shelf ID.

```json
{
  "shelfId": "<shelf-uuid>",
  "type": "note",
  "title": "Ideas for later",
  "description": "First idea\nSecond idea"
}
```

Verify the note in `GET /api/entries?shelfId=<shelf-uuid>&type=note` and reopen it by ID. After moving it to Trash, use `GET /api/entries/trash?type=note` to find it and restore it to the same shelf.

### Movies & Series

Create either kind with `POST /api/entries`. The request requires `shelfId`, `type: "movie"`, `title`, `kind` (`movie` or `series`), and `watchStatus` (`planned`, `watching`, or `finished`). Optional fields are `description`, `sourceUrl`, and `posterUrl`. Update any of those fields with `PATCH /api/entries/:entryId`. Null clears optional URLs. Use `type=movie` on the active and Trash lists.

Send `{"sourceUrl":"https://movies.example.com/title"}` to `POST /api/entries/movie-preview` with the same bearer token. A successful lookup returns `{"posterUrl":"https://images.example.com/poster.jpg"}`. A page with no available metadata returns `{"posterUrl":null}`, so the entry can still be saved with a manual poster URL. The URL is a suggestion until the entry is saved.

### Physical Items

Send a bearer token and raw JSON to `POST /api/entries`. Use the UUID of an active shelf you own.

```json
{
  "shelfId": "<shelf-uuid>",
  "type": "physical_item",
  "title": "USB cables",
  "description": "Spare cables for travel",
  "quantity": 3,
  "condition": "Good"
}
```

Quantity accepts whole numbers from 1 to 2,147,483,647. Condition accepts 1 to 80 characters after trimming. Description is optional. To edit, send any of `title`, `description`, `quantity`, or `condition` to `PATCH /api/entries/:entryId`. Use `type=physical_item` in the active shelf and Trash lists. Restore returns the physical item to its original shelf.

### Entry organization

Send the same bearer token to `GET /api/entries/classification` to list the account's categories and tags. Each label has an `id` and `name`. Entry responses include a nullable `category` and a `tags` array.

To save labels on an active entry, send raw JSON to `PATCH /api/entries/:entryId/classification`:

```json
{"category":"Travel","tags":["Pack first","Weekend"]}
```

This replaces the previous category and tags. Missing labels are created and matching names from the same account are reused case-insensitively. Labels have 1–40 characters after trimming, and each entry can have up to 12 tags. Send `{"category":null,"tags":[]}` to clear them.

List matching entries on a shelf with `GET /api/entries?shelfId=<shelf-uuid>&type=note&categoryId=<category-uuid>&tagId=<tag-uuid>`. Each optional label filter narrows the results along with the entry type.

Send `{"shelfId":"<destination-shelf-uuid>"}` to `POST /api/entries/:entryId/move` to move an active entry to an active shelf you own. The response retains the entry ID, labels, and type-specific fields. If you trash the entry later, restore uses the new shelf.

### Images

In Postman, send `POST /api/entries/image` with the owner's bearer token. Under **Body → form-data**, use `image` as a File field and `shelfId` and `title` as Text fields. Optional Text fields include `description` and `classification`. The `classification` value is JSON such as `{"category":"References","tags":["SQL"]}`. Let Postman generate the multipart boundary.

The API accepts one JPEG, PNG, or WebP up to 5 MiB. A successful upload returns `201` with the saved entry and the resized image's dimensions and byte count. An unsupported or unreadable image returns `415`. An oversized image returns `413`. Use `type=image` to list saved or trashed images. `GET /api/entries/:entryId/image` returns `{ "imageUrl": "…" }` for an active image owned by the caller. The link expires after five minutes.

Use `PATCH /api/entries/:entryId` to edit the title and description. Entry and cabinet Trash preserve the stored file. Permanent deletion with `confirm=true` removes the file. Storage failures during deletion return `503` and leave the item available for a retry. Once cleanup starts, restore returns `409` until deletion is completed.

### AI Smart Add

In Postman, send `POST /api/entries/image/analyze` with your Cubby access token and one `image` File field under **Body → form-data**. Use a sample image without personal or confidential information on the Gemini free tier. [Google's unpaid service terms](https://aistudio.google.com/docs/terms#unpaid-services)

Successful analysis returns `{ "suggestions": { "title": "Shelf sketch", "extractedText": null, "category": "Projects", "tags": ["Woodworking"], "summary": "A sketch with measurements." } }`. A `200` with `{ "suggestions": null }` means there was no usable result. `429` indicates a Cloudflare quota or capacity limit, `502` indicates a failed or invalid upstream response, `503` means analysis is unavailable, and `504` means the request timed out. Manual save remains available through `POST /api/entries/image`.

For local development, install `ai-service/requirements.txt` in a Python environment. Set the same `SMART_ADD_TOKEN` in both processes and set `SMART_ADD_ORIGIN=http://127.0.0.1:8001` in Express. Export `GEMINI_API_KEY` and, optionally, `GEMINI_MODEL` into the FastAPI process environment before running `python -m uvicorn main:app --host 127.0.0.1 --port 8001` from `ai-service/`. The default model is `gemini-3.1-flash-lite`. Check `GET /health` on FastAPI for liveness and run `python -m unittest -v` in its directory. [Google AI Studio API keys](https://aistudio.google.com/apikey) · [Gemini model](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)

The internal `POST /analyze` accepts the shared bearer token and a raw normalized WebP up to 5 MiB and 2,048 pixels per side. It returns the same success shape. Invalid service auth returns `401`. FastAPI sends the normalized image inline with the structured-output prompt, and Express retains the user's access token. Hosted Cloudflare credentials go in the FastAPI environment. [AI deployment runbook](cubby-bot-deploy.md)

### Cubby Bot

In Postman, send `POST /api/cubby/plan` with a confirmed Cubby access token. Under **Body → form-data**, enter a `message` such as “Ilipat ang bookmark na Woodworking sa Workshop cabinet, shelf na Ideas.” You can also send an `image` file with or without a message. Use sample content with the Gemini free tier.

A successful response contains `{ plan, entries, shelves }`. The plan identifies one action and its editable fields. The two arrays list up to 20 matching entries and destination shelves from the signed-in owner's collection. An empty result uses `plan: null`. To apply an approved change, use the existing owner-scoped entry endpoint for that action. Planning performs no writes. For new bookmarks, notes, movies or series, and physical items, `POST /api/entries` accepts optional `classification: { category, tags }` and saves those labels with the entry in one transaction.

Express forwards only the submitted message and an optional normalized WebP to the internal `POST /plan` as JSON `{ message, image }`, using the same service token as Smart Add. FastAPI returns `{ plan }` and does not receive lookup results. Error statuses follow the Smart Add contract. [Cubby Bot spec](cubby-bot-spec.md)

### Collection search

In Postman, send `GET http://localhost:3000/api/entries/search?q=SQL&sort=newest&limit=2` against the updated local API. Use **Authorization → Bearer Token** with a signed-in account's Supabase access token. Omit the token to verify `401`. A request with valid auth returns `200`, including an empty page if nothing matches.

`q` matches a case-insensitive literal substring of the title or description. Omit it or leave it blank to browse active entries. Combine it with any of `cabinetId`, `shelfId`, `categoryId`, `tagId`, or `type`. Each accepts one value. Search omits trashed entries, entries in trashed cabinets, and other accounts' data.

The response contains `{ items, nextOffset }`. Each item includes `id`, `type`, `title`, `descriptionExcerpt`, `createdAt`, `cabinetId`, `cabinetName`, `shelfId`, and `shelfName`. Excerpts contain up to 240 characters. `sort` accepts `newest` (default) or `oldest`. The API defaults to 30 results per page and accepts up to 100. To fetch the next page, keep the same query, filters, and sort, and pass `nextOffset` as `offset`. A null offset marks the end. [OpenAPI contract](openapi.yaml)

### Collection analytics

In Postman, send `GET http://localhost:3000/api/analytics/summary` with the Supabase access token under **Authorization → Bearer Token**. Leave the query parameters and request body empty. A valid account receives `200` with `{ totals, byType, byCategory, recentEntries }`. A missing or invalid token returns `401`.

`totals` counts active cabinets, their shelves, and their active entries. `byType` includes all five types even when a type has zero entries. `byCategory` lists populated categories and appends **Uncategorized** with a null `categoryId` when needed. The group counts each add up to the entry total. A saved physical item contributes one entry.

`recentEntries` contains up to five entries, newest by creation time with entry ID as the tie-breaker. Each entry includes its type, cabinet, and shelf details. Trashing a cabinet hides its shelves and entries from the summary. For a smoke test, compare the summary before and after trashing and restoring a disposable entry. [OpenAPI contract](openapi.yaml)

## API conventions to decide in module specs
- Use consistent JSON response and error shapes.
- Validate request bodies and query parameters.
- Paginate list endpoints.
- Return `401` for unauthenticated requests, `403` for ineligible accounts, and `404` for private resources unavailable to the caller.
- Scope private resource queries to the authenticated user.
- Document finalized endpoints in OpenAPI after each API module.
