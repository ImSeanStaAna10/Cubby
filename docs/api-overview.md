# API Overview — Draft

The frontend uses Supabase Auth for sign-in and the Express API for Cubby data. FastAPI remains an internal AI service boundary.

## Foundation health check

`GET /api/health` runs `SELECT 1` through Prisma. It returns `200` with `{"status":"ok"}` when PostgreSQL responds and `503` with `{"status":"unavailable"}` when the connectivity check fails. Both responses use `Cache-Control: no-store`. See the [OpenAPI contract](openapi.yaml).

To run the API locally, use Node.js 24 or newer. In `api/`, run `npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL` to a PostgreSQL database you can access. Then run `npm run build` and `npm start`. The default URL is `http://localhost:3000/api/health`.

From `api/`, set `TEST_DATABASE_URL` in the shell or `api/.env` to a disposable PostgreSQL database and run `npm test`. The command builds the API and runs the Vitest suite, which covers environment validation, Supabase bearer authentication, and HTTP health checks with real PostgreSQL connectivity and a simulated outage. To run only environment validation, use `npm test -- test/env.test.js`.

## Current account

`GET /api/auth/me` takes a Supabase access token in the `Authorization: Bearer <access_token>` header. It returns `200` with `{"id":"<user-id>","email":"<email>"}` for a confirmed, non-anonymous account. Missing, invalid, or expired tokens return `401`. Ineligible accounts return `403`. Supabase Auth outages or unavailable configuration return `503`. See the [OpenAPI contract](openapi.yaml).

To enable the route locally, set `SUPABASE_URL` to your HTTPS project URL and `SUPABASE_PUBLISHABLE_KEY` to its `sb_publishable_` key in `api/.env`. Set both together. With both omitted, the API starts in health-only mode for authentication purposes and `/api/health` remains available.

In Postman, send `GET http://localhost:3000/api/auth/me` with **Bearer Token** set to the access token from the Supabase login response.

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
