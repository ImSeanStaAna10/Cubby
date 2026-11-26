# Project Progress

## Current status

- Module 0 Foundation is complete locally. The Express API checks PostgreSQL through Prisma, and the React shell provides Dashboard and Settings, desktop and mobile navigation, a cabinet mascot, and light and dark themes. [API setup](api-overview.md#foundation-health-check) · [Frontend decisions](architecture/decisions/ADR-002-foundation-frontend.md)
- Local formatting, lint, type checking, and production builds passed. All seven backend tests and three Chromium browser tests passed. The Vite development proxy returned HTTP 200 from the Express API against Supabase.
- [MVP acceptance criteria](acceptance-criteria.md) are drafted by module and checked against the feature scope, module roadmap, and draft ERD. The draft lists product decisions that still need confirmation.
- The [add-photo Mermaid flowchart](../diagrams/flowchart-add-photo.mmd) was reviewed. It uses labeled decisions and returns invalid files to image selection.

## In progress

- GitHub Actions is configured for API and web checks on pushes and pull requests. Hosted verification is pending publication of the changes.

## Next

1. Draft and review the Module 1 Authentication spec.
2. Resolve the remaining MVP and ERD decisions before the modules and migrations that depend on them.

## Carried forward

- Images and AI Smart Add own the remaining add-photo flow details. Show a preview after validation, route AI timeouts and errors to manual entry, allow users to discard suggestions, and let users correct validation errors before retrying a save. The diagrams.net visual review can happen alongside those modules.

## Decision log

[Application stack](architecture/decisions/ADR-001-stack.md) · [Foundation frontend](architecture/decisions/ADR-002-foundation-frontend.md)
