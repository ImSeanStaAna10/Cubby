# ADR-010 Render deployment

Render hosts Cubby's React build as a static site and the Express API as a separate web service. Both use the GitHub `main` branch. Release the API manually from the dashboard using its Dockerfile. Client-side routes fall back to the static site's `index.html`. API responses use JSON.

The deployed frontend uses `VITE_API_ORIGIN` to call Express. Express allows browser access from the configured `WEB_ORIGIN` and verifies the Supabase token on private routes. Local development continues to use the Vite proxy.

The initial deployment uses a free API service backed by the existing Supabase database and storage. Reviewed database migrations are applied before publishing schema changes to `main`. GitHub Actions apply the same migrations independently to disposable PostgreSQL as part of CI.

The API image builds TypeScript and generates its Prisma client in a separate stage. The runtime runs Node as a non-root user and reads deployment credentials and the database CA certificate from Render at runtime.

[Render Blueprint](../../../render.yaml) · [Deployment guide](../../ci-cd.md)
