# ADR-009 Entry organization

Entries can have one optional category and up to 12 tags. Categories and tags belong to one account and can be reused across that account's cabinets. The organizer trims and normalizes names, reuses them case-insensitively, and preserves the display name from the first save. Label changes and any new labels are saved in one transaction.

The migration adds a nullable category reference and a tag join table. Existing entries load as uncategorized with an empty tag list. Row-level security is enabled on all new tables.

An active entry can move to any active shelf the owner can access. The API locks the source and destination cabinets in a consistent order, then verifies that the shelves and entry are still eligible before changing the shelf ID. Subsequent Trash and restore use the new shelf.

[Entry organization spec](../../entry-organization-spec.md) · [API contract](../../api-overview.md#entry-organization)
