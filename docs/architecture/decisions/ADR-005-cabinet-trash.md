# ADR-005 Cabinet Trash

## Status

Accepted for Module 2.

## Decision

- `Cabinet.trashedAt` controls visibility. Shelves keep their original cabinet and saved position when a cabinet moves to Trash. Restore clears the timestamp. Trash retention is manual.
- A separate Trash route requires explicit confirmation for permanent deletion. The database cascades the deletion to shelves. The API scopes each operation to the verified account. Restore and permanent delete check the Trash state in the same database write.
- Shelf mutations lock the active cabinet row to coordinate with Trash operations. Reordering validates the full list of IDs and updates all positions in one transaction.
- Module 3 adds individual entry Trash and extends cabinet visibility checks to entry routes. Module 4 preserves attached files for restore and handles Storage cleanup on permanent deletion.
