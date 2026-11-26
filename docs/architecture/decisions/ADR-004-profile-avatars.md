# ADR-004 Private profile avatars

## Status

Accepted for Module 1A on 2026-11-27.

## Decision

- Store Cubby profile data in one `AppUser` row per Supabase identity. Express scopes queries to the verified ID. PostgreSQL row-level security prevents direct access through the Supabase Data API.
- Use the verified user's access token for a private `profile-avatars` bucket with owner policies. Normalize uploaded pictures to WebP and store the object path in PostgreSQL. Return a five-minute signed URL on profile reads. [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- Upload and sign a new object before updating the profile. Serialize avatar changes per user so a concurrent update cannot delete the active image. Remove displaced files after the profile update. If the database outcome is uncertain or cleanup fails, log the private object path for follow-up.

## Verification

The first migration applied cleanly to disposable PostgreSQL and matched the Prisma schema. Vitest exercises the profile API against that database with a Storage fixture. Hosted verification uses two Supabase accounts and the private bucket. [Profile API and Postman checks](../../api-overview.md#profile-personalization)
