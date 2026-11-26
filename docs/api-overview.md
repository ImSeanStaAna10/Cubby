# API Overview — Draft

The frontend uses Supabase Auth for sign-in and the Express API for Cubby data. FastAPI remains an internal AI service boundary.

## Foundation health check

`GET /api/health` runs `SELECT 1` through Prisma. It returns `200` with `{"status":"ok"}` when PostgreSQL responds and `503` with `{"status":"unavailable"}` when the connectivity check fails. Both responses use `Cache-Control: no-store`. See the [OpenAPI contract](openapi.yaml).

To run the API locally, use Node.js 24 or newer. In `api/`, run `npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL` to a PostgreSQL database you can access. Then run `npm run build` and `npm start`. The default URL is `http://localhost:3000/api/health`.

From `api/`, set `TEST_DATABASE_URL` in the shell or `api/.env` to a disposable PostgreSQL database. Apply migrations with `npx prisma migrate deploy` using that same database as `DATABASE_URL`, then run `npm test`. The command builds the API and runs the Vitest suite, which covers environment validation, Supabase bearer authentication, and HTTP health checks with real PostgreSQL connectivity and a simulated outage. To run only environment validation, use `npm test -- test/env.test.js`.

## Current account

`GET /api/auth/me` takes a Supabase access token in the `Authorization: Bearer <access_token>` header. It returns `200` with `{"id":"<user-id>","email":"<email>"}` for a confirmed, non-anonymous account. Missing, invalid, or expired tokens return `401`. Ineligible accounts return `403`. Supabase Auth outages or unavailable configuration return `503`. See the [OpenAPI contract](openapi.yaml).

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

## Planned endpoints

| Area | Draft endpoints |
|---|---|
| Cabinets | GET/POST /api/cabinets, GET/PATCH/DELETE /api/cabinets/:cabinetId |
| Shelves | GET/POST /api/cabinets/:cabinetId/shelves, PATCH/DELETE /api/shelves/:shelfId |
| Entries | GET/POST /api/entries, GET/PATCH/DELETE /api/entries/:entryId |
| Media | POST /api/media |
| AI | POST /api/ai/image-suggestions; Express forwards request to FastAPI |
| Analytics | GET /api/analytics/summary, /by-type, /by-category |

## API conventions to decide in module specs
- Use consistent JSON response and error shapes.
- Validate request bodies and query parameters.
- Paginate list endpoints.
- Return 401 for unauthenticated requests and 403 when the caller lacks access.
- Scope private resource queries to the authenticated user.
- Document finalized endpoints in OpenAPI after each API module.

These routes are planning placeholders, not a frozen API contract.
