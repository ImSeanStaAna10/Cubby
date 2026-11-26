# API Overview — Draft

The frontend calls only the Express API. FastAPI remains an internal AI service boundary.

## Foundation health check

`GET /api/health` runs `SELECT 1` through Prisma. It returns `200` with `{"status":"ok"}` when PostgreSQL responds and `503` with `{"status":"unavailable"}` when the connectivity check fails. Both responses use `Cache-Control: no-store`. See the [OpenAPI contract](openapi.yaml).

To run the API locally, use Node.js 24 or newer. In `api/`, run `npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL` to a PostgreSQL database you can access. Then run `npm run build` and `npm start`. The default URL is `http://localhost:3000/api/health`.

To run the test suite, set `TEST_DATABASE_URL` in the shell or `api/.env` to a disposable PostgreSQL database and run `npm test` from `api/`. The suite exercises the health endpoint over HTTP with real PostgreSQL connectivity and a simulated outage.

## Planned endpoints

| Area | Draft endpoints |
|---|---|
| Auth | POST /api/auth/register, POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me |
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
