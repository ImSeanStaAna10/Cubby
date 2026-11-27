# Draft Relational ERD

This document records the implemented profile, cabinet, shelf, bookmark, and note relationships alongside the proposed MVP entities. [Relationship diagram](../../diagrams/erd.mmd)

## Proposed entities
- AppUser: planned Cubby profile keyed by the Supabase Auth user ID. The first Prisma migration implements the [Profile Personalization spec](../profile-personalization-spec.md) with a UUID primary key, an optional 50-character display name, an optional private avatar object path, and creation and update timestamps. Supabase Auth owns email verification and password storage.
- Cabinet: belongs to one user. It stores a name, theme color, icon, finish, up to four validated sticker placements, an optional private cabinet photo path, and a nullable trash timestamp. Its descendants and photo stay linked in Trash.
- A shelf belongs to one cabinet and stores a name and display order. A shelf with an entry in either active or trashed state is occupied.
- An entry belongs to one shelf and stores a title, description, type, and timestamps. The implemented entry types are `bookmark` and `note`. A nullable trash timestamp records whether the entry was individually moved to Trash.
- Category: classification for entries. Decide whether categories are global, user-created, or both.
- Attachment: image/file metadata and storage URL; belongs to one entry.
- Tag: reusable label.
- EntryTag: junction table for the many-to-many relationship between entries and tags.
- A `BookmarkDetail` stores the normalized HTTP(S) URL for one bookmark entry. The API saves both rows together and derives the hostname from the URL when reading it.
- MovieDetail: optional one-to-one details for movie/series entries, including watch status and release year.
- PhysicalItemDetail: optional one-to-one details for physical-item entries, including condition and quantity.

## Core relationships
- AppUser 1-to-many Cabinet.
- Cabinet 1-to-many Shelf.
- Shelf 1-to-many Entry.
- Category 1-to-many Entry.
- Entry 1-to-many Attachment.
- Entry many-to-many Tag through EntryTag.
- Entry optional one-to-one BookmarkDetail, MovieDetail, or PhysicalItemDetail.

## Entry fields

| Table | Field | PostgreSQL type and constraint |
| --- | --- | --- |
| `entries` | `id` | UUID primary key |
| `entries` | `shelf_id` | Required UUID foreign key to `shelves.id` |
| `entries` | `type` | Required `entry_type` enum with values `bookmark` and `note` |
| `entries` | `title` | Required `VARCHAR(160)` |
| `entries` | `description` | Nullable `VARCHAR(2000)`. Bookmarks may omit it. The API requires it for a note and preserves line breaks. |
| `entries` | `trashed_at` | Nullable timestamp recording individual Trash state |
| `entries` | `created_at`, `updated_at` | Required creation and last-update timestamps |
| `bookmark_details` | `entry_id` | UUID primary key and foreign key to `entries.id` |
| `bookmark_details` | `url` | Required `VARCHAR(2048)` validated by the API |

Notes store their plain-text body in `entries.description` and use only the entry row. [Notes spec](../entry-notes-spec.md)

The shelf foreign key and bookmark detail foreign key use `ON DELETE CASCADE` so a permanent cabinet deletion removes its entire tree. The standalone shelf delete operation checks for both active and trashed entries. The API resolves ownership through `entries.shelf_id` → `shelves.cabinet_id` → `cabinets.owner_id` and scopes entries to active cabinets. [Entry data and Trash](../architecture/decisions/ADR-007-bookmark-entries.md)

## Data integrity questions for later entry slices

1. Are categories global, user-created, or both?
2. Are categories optional for all entry types?
3. How are tags created and reused across entries?
