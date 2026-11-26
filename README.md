# Personal Cabinet — Planning Bundle

This bundle captures the current product direction, design choices, relational data model draft, diagrams, SDD workflow, agent skills, and CI/CD plan. The Foundation backend lives in `api/`. See the [API overview](docs/api-overview.md#foundation-health-check) for setup and verification.

## Product
A private digital cabinet for saving and organizing pictures, screenshots, links, movies, notes, and records of physical belongings.

## Agreed stack
- React + TypeScript + Vite + Tailwind CSS
- Node.js + Express + TypeScript
- PostgreSQL hosted with Supabase
- Prisma ORM
- Supabase Storage for image files
- Python + FastAPI for AI suggestions
- Axios for HTTP requests
- TanStack Query for server-data caching
- React state/context initially; Redux Toolkit only if complex client-only state is needed

## Design direction
Bright playful cartoon style, cute cabinet-character mascot in the interface, orange/yellow/sky-blue palette, light and dark themes, desktop sidebar and mobile bottom navigation.

## Reading order
1. docs/product-brief.md
2. docs/feature-scope.md
3. docs/design-system.md
4. docs/architecture.md
5. docs/database/erd.md
6. docs/sdd-workflow.md and docs/module-roadmap.md
7. Relevant module spec and agent skill before implementation

Mermaid source diagrams are in the diagrams folder and can be reviewed or recreated in diagrams.net.
