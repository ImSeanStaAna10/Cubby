# Draft Relational ERD

First-pass model for review. Final columns and constraints follow approved requirements and normalization review. See diagrams/erd.mmd for the compact relationship diagram.

## Proposed entities
- AppUser: planned Cubby profile keyed by the Supabase Auth user ID. The first Prisma migration implements the [Profile Personalization spec](../profile-personalization-spec.md) with a UUID primary key, an optional 50-character display name, an optional private avatar object path, and creation and update timestamps. Supabase Auth owns email verification and password storage.
- Cabinet: belongs to one user. It stores a name, theme color, icon, finish, up to four validated sticker placements, an optional private cabinet photo path, and a nullable trash timestamp. Its descendants and photo stay linked in Trash.
- Shelf: belongs to one cabinet; name and display order.
- Entry: belongs to one shelf; common title, description, type, category, timestamps, and a nullable trash timestamp for individual deletion and restore.
- Category: classification for entries. Decide whether categories are global, user-created, or both.
- Attachment: image/file metadata and storage URL; belongs to one entry.
- Tag: reusable label.
- EntryTag: junction table for the many-to-many relationship between entries and tags.
- BookmarkDetail: optional one-to-one details for a bookmark entry, including URL and source title.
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

## Data integrity questions before migrations
1. Are shelves required for every entry, or may an entry be directly inside a cabinet?
2. Are categories global, user-created, or both?
3. Can one entry belong to multiple shelves, or exactly one?
4. How do we ensure an entry's shelf belongs to an active cabinet owned by the authenticated user?
