# Module 1A Profile Personalization

Approved. Follows [Authentication](architecture/decisions/ADR-003-supabase-auth.md) and comes before Cabinets and Shelves.

## Scope

Add a Profile section in Settings with an editable display name and an optional profile picture. Show the saved name on the private Dashboard. Beside Cubby, use the avatar as the head of a cartoon friend. Use initials in the same spot when there is no picture. Show the verified account email as read-only.

## Acceptance criteria

- An existing email or Google account can open Profile with defaults. A trimmed display name of 1–50 characters can be saved, cleared to restore the default, and seen after reload and sign-in.
- A user can preview, upload, replace, or remove their own avatar. JPEG, PNG, and WebP up to 5 MiB are accepted if the contents match the image type. Unsupported, oversized, or invalid files show an actionable message and keep the saved avatar.
- A signed-out request returns HTTP 401. Another account cannot read or mutate the profile or avatar by submitting someone else's ID or storage path.
- During a save, Settings prevents duplicate submits. A failed save preserves the last saved profile and allows a retry.

## API and data

- `GET /api/profile` reads the current user's profile. `PATCH /api/profile` saves the name or clears it with `null`. `PUT /api/profile/avatar` accepts one multipart image. `DELETE /api/profile/avatar` clears the image.
- Add `AppUser` with a UUID primary key matching the verified Supabase user ID, nullable display name and avatar path, and timestamps. Return defaults before the first write so existing accounts can use the feature without a backfill.
- Store image files in a private Supabase bucket with owner-scoped access. Keep the object path in PostgreSQL and issue a short-lived display URL only to the owner. [Supabase private storage](https://supabase.com/docs/guides/storage/buckets/fundamentals)

## Tasks and checks

1. **Backend** — Review the ERD and create the first Prisma migration. Reuse bearer verification. Configure the private bucket and storage access policies. Validate uploads and use a new object path on replacement. Change the profile reference only after an upload succeeds and handle cleanup when a write fails or replaces an old file. Update OpenAPI.
2. **Frontend** — Build the Settings form with preview, initials fallback, and accessible status messages. Use Axios and TanStack Query with account-scoped caching. Refresh the Dashboard identity after a save.
3. **Verification** — Run Vitest for ownership, name validation, invalid uploads, and storage/database failures. Check the API in Postman with two accounts. After backend review, run Playwright for editing, avatar lifecycle, reload, and sign-out.

Dependencies are the existing Auth middleware, a reviewed PostgreSQL migration, and a private Supabase Storage bucket with owner policies.
