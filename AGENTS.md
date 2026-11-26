# Project Instructions for Coding Agents

## Before changing code
1. Read docs/progress.md and the spec for the assigned module.
2. Read the matching skill under .agents/skills/.
3. Confirm acceptance criteria and dependencies before implementation.

## Work method
- Follow spec-driven development: spec, backend, API verification, frontend, integration, documentation.
- Work on one assigned module at a time. Do not start later modules early.
- Keep the main API a modular monolith; FastAPI is a separate AI service.
- Express structure: Routes, Middleware, Controllers, Services, Prisma/data access.
- React is the View; the API does not render HTML pages.
- Keep AI suggestions reviewable; FastAPI must not write cabinet records to PostgreSQL.
- Enforce ownership on every private resource lookup and mutation.
- Store image files in Supabase Storage and URLs/metadata in PostgreSQL.
- Use Axios and TanStack Query for server data. Do not add Redux unless complex shared client-only state is demonstrated.
- Follow KISS, DRY, separation of concerns, input validation, and accessibility.
- Update docs/progress.md after each completed module. Record decisions in docs/architecture/decisions/.

## Completion checklist
- Acceptance criteria are met.
- Backend and frontend checks pass for the module.
- API contract and migrations match the implementation.
- Loading, empty, validation, success, and failure states are handled.
- Documentation and progress notes are current.
