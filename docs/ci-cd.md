# CI/CD Plan

## Continuous Integration
Start CI in the foundation module. Run checks on every pull request and push:
- Express API runs formatting, lint, TypeScript, the production build, and Vitest.
- React app runs formatting, lint, TypeScript, production build, and Playwright browser tests in [Web CI](../.github/workflows/web-ci.yml).
- FastAPI service: lint/type checks and tests once that service exists.
- Prisma validates the schema and applies migrations to a disposable PostgreSQL service before the health and profile integration tests in [API CI](../.github/workflows/api-ci.yml).
- Keep secrets out of the repository; use environment variables in CI and hosting.

## Continuous Deployment

The [Render Blueprint](../render.yaml) defines an Express web service and a React static site. Both link to `main` and use **After CI Checks Pass**. Pull requests and pushes to `develop` run GitHub Actions. Merge a reviewed `develop` change into `main` to release it. Render builds the service affected by changes in its root directory.

### First Render deploy

1. In Render, create a **Blueprint**, connect the Cubby repository, choose `main`, and use `render.yaml`. The first deployment uses a free API instance in Singapore and a static frontend. [Render Blueprints](https://render.com/docs/infrastructure-as-code)
2. Fill in the requested values in Render.

   | Service | Variable | Value |
   | --- | --- | --- |
   | API | `DATABASE_URL` | Supabase PostgreSQL **Session pooler** connection URL, on port `5432`. Percent-encode special characters in the database password and include `sslmode=verify-full` in the URL query. |
   | API | `SUPABASE_URL` | Supabase project URL |
   | API | `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
   | API | `WEB_ORIGIN` | Frontend HTTPS origin, expected `https://cubby-personal-digital-cabinet.onrender.com` |
   | Web | `VITE_API_ORIGIN` | API HTTPS origin, expected `https://cubby-personal-digital-cabinet-api.onrender.com` |
   | Web | `VITE_SUPABASE_URL` | Same Supabase project URL used by the API |
   | Web | `VITE_SUPABASE_PUBLISHABLE_KEY` | Same Supabase publishable key used by the API |

3. Check the URLs assigned by Render. If either hostname differs, update the corresponding origin variable and redeploy its service. Save the frontend's actual HTTPS origin as **Site URL** in Supabase **Authentication → URL Configuration**. Allow the full `/auth/callback` and `/reset-password` URLs on that origin. Keep localhost entries for local development. [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
4. Open `/api/health` on the API and confirm HTTP `200`. Open the frontend, sign in with a test account, and verify that Dashboard loads after a direct refresh. Verify the Google sign-in and password recovery redirects as well. The free API can take about a minute to wake after idling. [Render free instance behavior](https://render.com/docs/free#spinning-down-on-idle)

Keep the database URL in the API's Render settings. Render supplies `PORT`. The frontend's `VITE_` settings are public build inputs. The API accepts cross-origin browser reads from the configured frontend and still verifies Supabase tokens for private routes.

### Database migrations

The API uses the existing Supabase PostgreSQL database. Before releasing a schema change to `main`, review it and run `npm exec -- prisma migrate deploy` from `api/` with `DATABASE_URL` pointing to the intended Supabase session pooler. Check `npm exec -- prisma migrate status` afterward. The free Render service deploys the app against that migrated schema. GitHub Actions test migrations on disposable PostgreSQL.

[Supabase database connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Branching
feature/<module> → develop → main. A module is ready to merge when its spec acceptance criteria and CI checks pass.
