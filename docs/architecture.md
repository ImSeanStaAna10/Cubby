# System Architecture

## Proposed stack
| Layer | Choice |
|---|---|
| Web UI | React + TypeScript + Vite + Tailwind CSS |
| HTTP client | Axios |
| Server-state cache | TanStack Query |
| Main API | Node.js + Express + TypeScript |
| API structure | Routes → Controllers → Services → Prisma/data access |
| Relational database | PostgreSQL hosted with Supabase |
| ORM and migrations | Prisma |
| Image storage | Supabase Storage |
| AI boundary | Python + FastAPI |
| Authentication | Supabase Auth issues access tokens and Express verifies them |

## Architecture diagram
See diagrams/system-architecture.mmd.

## Responsibilities
### React application
- Renders screens and mascot.
- Uses Axios for HTTP requests.
- Uses TanStack Query for API data caching, query invalidation, and mutation lifecycle.
- Uses local React state for simple UI state. Add Redux Toolkit only if complex shared client-only state emerges.

### Express API
- Verifies Supabase access tokens and owns authorization, validation, business rules, and API responses.
- Follows Routes → Controllers → Services → Prisma/data access.
- Calls FastAPI for AI suggestions; provider keys never reach the browser.
- Persists approved entries and media metadata to PostgreSQL.

### FastAPI service
- Accepts a controlled image-analysis request from Express.
- Returns validated structured suggestions.
- Does not connect to or write cabinet data in PostgreSQL.

### Supabase services
- PostgreSQL stores relational records.
- Storage stores image files; database rows store URLs and metadata.
- Supabase Auth manages user identity, credentials, and sessions. [Authentication decision](architecture/decisions/ADR-003-supabase-auth.md)

## Engineering principles
- Build a modular monolith for the main API; keep AI as a separate service.
- Keep modules independently understandable and testable.
- Validate input at the API boundary and enforce authorization in data queries.
- Use pagination for large lists and lazy-load media previews.
- Measure before adding performance complexity.
