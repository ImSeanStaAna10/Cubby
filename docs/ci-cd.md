# CI/CD Plan

## Continuous Integration
Start CI in the foundation module. Run checks on every pull request and push:
- Express API runs formatting, lint, TypeScript, the production build, and Vitest.
- React app runs formatting, lint, TypeScript, production build, and Playwright browser tests in [Web CI](../.github/workflows/web-ci.yml).
- FastAPI service: lint/type checks and tests once that service exists.
- Prisma: validate the schema and run health integration tests with a disposable PostgreSQL service in [API CI](../.github/workflows/api-ci.yml). Add migration checks when the first migration is introduced.
- Keep secrets out of the repository; use environment variables in CI and hosting.

## Continuous Deployment
Add CD after a working end-to-end MVP and hosting targets are selected:
- Pull request: CI only.
- Merge to develop: deploy a preview/staging build if hosts support it.
- Merge to main: deploy production after all required checks pass.
- Review database migrations before production.

## Branching proposal
feature/<module> → develop → main. A module is ready to merge when its spec acceptance criteria and CI checks pass.

Hosting providers and environment layout remain open decisions. Never commit credentials, JWT secrets, database passwords, or AI provider keys.
