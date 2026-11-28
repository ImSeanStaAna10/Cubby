# Draft Relational ERD

This document records the implemented profile, cabinet, shelf, bookmark, note, movie, and physical-item relationships alongside the proposed MVP entities. [Relationship diagram](../../diagrams/erd.mmd)

## Proposed entities
- AppUser: planned Cubby profile keyed by the Supabase Auth user ID. The first Prisma migration implements the [Profile Personalization spec](../profile-personalization-spec.md) with a UUID primary key, an optional 50-character display name, an optional private avatar object path, and creation and update timestamps. Supabase Auth owns email verification and password storage.
- Cabinet: belongs to one user. It stores a name, theme color, icon, finish, up to four validated sticker placements, an optional private cabinet photo path, and a nullable trash timestamp. Its descendants and photo stay linked in Trash.
- A shelf belongs to one cabinet and stores a name and display order. A shelf with an entry in either active or trashed state is occupied.
- An entry belongs to one shelf and stores a title, description, type, and timestamps. The entry types are `bookmark`, `note`, `movie`, `physical_item`, and `image`. A nullable trash timestamp records whether the entry was individually moved to Trash.
- Category: a private, reusable owner-created label. Entries may be uncategorized.
- Attachment: the private Storage object path, dimensions, and byte count for one image entry. The API generates an expiring read URL on request.
- Tag: a private, reusable owner-created label. The entry organizer creates missing labels when saving.
- EntryTag: junction table for the many-to-many relationship between entries and tags.
- A `BookmarkDetail` stores the normalized HTTP(S) URL for one bookmark entry. The API saves both rows together and derives the hostname from the URL when reading it.
- MovieDetail: one-to-one details for movie and series entries, with kind, watch status, and optional HTTPS source and poster URLs. The entry stores the title and description.
- PhysicalItemDetail: one-to-one details for physical-item entries with a positive quantity and a required condition label. The entry stores the title and description.

## Core relationships
- AppUser 1-to-many Cabinet.
- Cabinet 1-to-many Shelf.
- Shelf 1-to-many Entry.
- AppUser 1-to-many Category and Tag.
- Category 1-to-many Entry. Each entry's category is optional.
- Entry optional one-to-one Attachment. Image entries require exactly one attachment through the upload API.
- Entry many-to-many Tag through EntryTag.
- Entry optional one-to-one BookmarkDetail, MovieDetail, or PhysicalItemDetail.

## Entry fields

| Table | Field | PostgreSQL type and constraint |
| --- | --- | --- |
| `entries` | `id` | UUID primary key |
| `entries` | `shelf_id` | Required UUID foreign key to `shelves.id` |
| `entries` | `category_id` | Nullable UUID foreign key to `entry_categories.id` with `ON DELETE SET NULL` |
| `entries` | `type` | Required `entry_type` enum with values `bookmark`, `note`, `movie`, `physical_item`, and `image` |
| `entries` | `title` | Required `VARCHAR(160)` |
| `entries` | `description` | Nullable `VARCHAR(2000)`. The API requires it for a note and preserves line breaks. |
| `entries` | `trashed_at` | Nullable timestamp recording individual Trash state |
| `entries`, `cabinets` | `purge_started_at` | Nullable timestamp preventing restore during an irreversible image cleanup that may need a retry |
| `entries` | `created_at`, `updated_at` | Required creation and last-update timestamps |
| `bookmark_details` | `entry_id` | UUID primary key and foreign key to `entries.id` |
| `bookmark_details` | `url` | Required `VARCHAR(2048)` validated by the API |
| `movie_details` | `entry_id` | UUID primary key and cascading foreign key to `entries.id` |
| `movie_details` | `kind` | Required `movie_kind` enum with values `movie` and `series` |
| `movie_details` | `watch_status` | Required `watch_status` enum with values `planned`, `watching`, and `finished` |
| `movie_details` | `source_url`, `poster_url` | Optional `VARCHAR(2048)` public HTTPS URLs validated by the API |
| `physical_item_details` | `entry_id` | UUID primary key and cascading foreign key to `entries.id` |
| `physical_item_details` | `quantity` | Required `INTEGER` with a positive value enforced in PostgreSQL |
| `physical_item_details` | `condition` | Required `VARCHAR(80)` with nonblank text validated by the API |
| `attachments` | `entry_id` | UUID primary key and cascading foreign key to `entries.id` |
| `attachments` | `storage_path` | Required unique private object path |
| `attachments` | `width`, `height`, `size_bytes` | Required positive `INTEGER` values for the stored WebP |
| `entry_categories`, `tags` | `id`, `owner_id` | UUID primary key and required cascading foreign key to `app_users.id` |
| `entry_categories`, `tags` | `name`, `normalized_name` | Required `VARCHAR(40)` display name and required `TEXT` normalized name. Each owner and normalized name pair is unique within its table. |
| `entry_tags` | `entry_id`, `tag_id` | Composite primary key of UUID foreign keys to `entries.id` and `tags.id`, both cascading |

Notes store their plain-text body in `entries.description` and use only the entry row. [Notes spec](../entry-notes-spec.md)

The shelf foreign key and bookmark detail foreign key use `ON DELETE CASCADE` so a permanent cabinet deletion removes its entire tree. The standalone shelf delete operation checks for both active and trashed entries. The API resolves ownership through `entries.shelf_id` → `shelves.cabinet_id` → `cabinets.owner_id` and scopes entries to active cabinets. [Entry data and Trash](../architecture/decisions/ADR-007-bookmark-entries.md)

The organizer reuses labels by normalized name per owner and saves the entry's label changes in one transaction. An entry can move between active shelves in the same account. [Entry organization](../architecture/decisions/ADR-009-entry-organization.md)
