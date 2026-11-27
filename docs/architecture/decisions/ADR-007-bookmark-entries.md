# ADR-007 Bookmark entries and Trash

## Status

Accepted for the Module 3 bookmark slice.

## Decision

Each bookmark has one `entries` row for data shared by entry types and one `bookmark_details` row for the URL. The API writes them in one transaction. A bookmark belongs to exactly one shelf and inherits the shelf cabinet's owner. The URL stays with its bookmark and the API derives the hostname during reads.

Cabinet Trash and individual entry Trash each have a timestamp. While a cabinet is in Trash, its contents are represented by the cabinet. Restoring the cabinet restores its previously active entries and makes individually trashed entries available in Trash again.

Standalone shelf deletion requires a shelf with zero entries across both states. Permanent cabinet deletion cascades through shelves, entries, and bookmark details. Entry changes and shelf deletion take the same cabinet lock to keep checks consistent when requests overlap.
