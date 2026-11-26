# ADR-001: Application Stack

- Status: Proposed, based on user-approved direction; revisit only if requirements change.
- Date: 2026-11-26

## Context
Portfolio app for saving and organizing mixed content. The user wants fast module-by-module development, relational database and ERD practice, React/TypeScript UI, and Python AI integration.

## Decision
- React + TypeScript + Vite + Tailwind CSS.
- Node.js + Express + TypeScript for the main API.
- PostgreSQL hosted with Supabase.
- Prisma for ORM and migrations.
- Supabase Storage for image files.
- Python + FastAPI for AI image/screenshot analysis.
- Axios for requests and TanStack Query for server-state cache.

## Rationale
- PostgreSQL supports the goal of practicing relational modeling and database design.
- Express/Node provides a fast TypeScript backend path.
- FastAPI keeps image-analysis code in Python.
- Media files are stored separately; PostgreSQL stores URLs and metadata.
- Server-data caching is separate from UI state.

## Consequences
- Main Express API plus separate AI service adds service-to-service error handling and deployment work.
- Supabase Auth is not planned initially; Express owns authentication.
- AI provider and hosting providers remain open decisions.
