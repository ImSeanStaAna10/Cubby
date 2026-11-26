# Project Progress

## Current status
- Product concept and initial feature scope drafted.
- Module 0 Foundation spec approved and its Express/TypeScript backend implemented. The [health endpoint](api-overview.md#foundation-health-check) checks PostgreSQL through Prisma.
- [MVP acceptance criteria](acceptance-criteria.md) drafted by module and checked against the feature scope, module roadmap, and draft ERD. Product decisions awaiting confirmation are listed in the draft.
- Stack direction: PERN plus Python FastAPI AI service.
- Frontend plan: Axios + TanStack Query; Redux Toolkit only if complex client-only state is needed.
- Cartoon style: bright playful, cute cabinet-character mascot, orange/yellow/sky-blue palette, light/dark themes.
- Navigation: desktop sidebar and mobile bottom navigation.
- The [add-photo Mermaid flowchart](../diagrams/flowchart-add-photo.mmd) was reviewed. It uses labeled decision paths and returns invalid files to image selection.

## In progress
- Foundation backend is ready for review. Local formatting, lint, Prisma validation, TypeScript, and production build checks passed. All seven automated tests passed, including HTTP health checks with disposable PostgreSQL 17 and an unavailable database. The compiled server also rejected invalid startup configuration without printing its value.
- GitHub Actions is configured for API checks on pushes and pull requests. The first hosted run is pending.

## Next
1. Review the Foundation backend.
2. After backend approval, implement and integrate the Foundation app shell, then verify the complete module.
3. Resolve the remaining MVP and ERD decisions before the modules and migrations that depend on them.

## Carried forward
- Images and AI Smart Add own the remaining add-photo flow details. Show a preview after validation, route AI timeouts and errors to manual entry, allow users to discard suggestions, and let users correct validation errors before retrying a save. The diagrams.net visual review can happen alongside those modules.

## Decision log
See architecture/decisions/ADR-001-stack.md.
