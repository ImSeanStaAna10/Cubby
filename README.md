# Personal Cabinet — Planning Bundle

This bundle captures the current product direction, design choices, relational data model draft, diagrams, SDD workflow, agent skills, and CI/CD plan. The Foundation includes an Express API in `api/` and a React app in `web/`.

## Run locally

Use Node.js 24 or newer. Start the Express API using the [backend setup instructions](docs/api-overview.md#foundation-health-check), then run the web app from a second terminal at the repository root.

```powershell
cd web
npm ci
npm run dev
```

Vite prints the local URL. The default is `http://localhost:5173`. To run the browser tests from `web/`, install Chromium with `npx playwright install chromium --only-shell` and run `npm test`.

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
