---
name: prisma-postgres
description: Use when designing or changing the Personal Cabinet relational schema, Prisma models, or PostgreSQL migrations.
---

# Prisma and PostgreSQL

- Read and update the ERD before changing database structure.
- Preserve normalized relationships and use primary/foreign keys and unique constraints where required.
- Prefer explicit tables for core business data; avoid hiding all type-specific data in an unvalidated JSON blob.
- Create reviewed migrations for schema changes; do not silently reset or drop user data.
- Add indexes based on real access paths, especially user-scoped lists and foreign keys.
- Use transactions for multi-row updates that must remain consistent.
- Enforce ownership in application queries; a foreign key alone does not authorize a user.
- Update the data dictionary, API specs, and progress notes when schema changes.
