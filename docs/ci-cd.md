# CI/CD Plan

## Continuous Integration
Start CI in the foundation module. Run checks on every pull request and push:
- Express API runs formatting, lint, TypeScript, the production build, and Vitest.
- React app runs formatting, lint, TypeScript, production build, and Playwright browser tests in [Web CI](../.github/workflows/web-ci.yml).
- FastAPI service: lint/type checks and tests once that service exists.
- Prisma validates the schema and applies migrations to a disposable PostgreSQL service before the health and profile integration tests in [API CI](../.github/workflows/api-ci.yml).
- Keep secrets out of the repository; use environment variables in CI and hosting.

## Continuous Deployment

Pull requests and branch pushes run GitHub Actions. Merge reviewed changes from `develop` into `main` before releasing the API.

### Deploy the API manually

Use a **Web Service** connected to the Cubby GitHub repository. To switch the current API service to Docker, pause its Blueprint configuration sync, then open **Settings → Build → Source → Edit** and choose the Cubby repo and Docker runtime. The API Dockerfile builds the Node 24 app and serves it on Render's assigned port. [Changing runtimes](https://render.com/docs/native-runtimes#changing-a-services-runtime) · [Render Docker setup](https://render.com/docs/docker#building-from-a-dockerfile)

| Setting | Value |
| --- | --- |
| Language | Docker |
| Branch | `main` |
| Region | Singapore |
| Root Directory | `api` |
| Dockerfile Path | `./Dockerfile` |
| Docker Build Context Directory | `.` |
| Docker Command | Leave blank to use the Dockerfile command |
| Health Check Path | `/api/health` |
| Auto-Deploy | Off, for manual releases |

Choose **Free** as the instance type for a free deployment. In **Environment**, configure the four API variables listed below and add the `supabase-ca.crt` secret file. The Docker image reads the certificate at `/etc/secrets/supabase-ca.crt` at runtime. Use the API URL assigned by Render as the static site's `VITE_API_ORIGIN` and rebuild the site if the API URL changes. [Render free instances](https://render.com/docs/free) · [Docker runtime secrets](https://render.com/docs/docker-secrets#accessing-secret-files-at-runtime)

For later releases, choose **Deploys → Manual Deploy → Deploy latest commit**. After the deploy goes live, check `/api/health` for HTTP `200` and `{"status":"ok"}`. [Render manual deploys](https://render.com/docs/deploys#manual-deploys)

### Environment variables and TLS

| Service | Variable | Value |
| --- | --- | --- |
| API | `DATABASE_URL` | Supabase PostgreSQL **Session pooler** connection URL, on port `5432`. Percent-encode special characters in the password and append `?sslmode=verify-full&sslrootcert=/etc/secrets/supabase-ca.crt` to the base URL. |
| API | `SUPABASE_URL` | Supabase project URL |
| API | `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| API | `WEB_ORIGIN` | The actual frontend HTTPS origin, for example `https://cubby-personal-digital-cabinet.onrender.com` |
| Web | `VITE_API_ORIGIN` | The actual API HTTPS origin, for example `https://cubby-personal-digital-cabinet-api.onrender.com` |
| Web | `VITE_SUPABASE_URL` | Same Supabase project URL used by the API |
| Web | `VITE_SUPABASE_PUBLISHABLE_KEY` | Same Supabase publishable key used by the API |

1. On the API service, open **Environment → Secret Files** and add `supabase-ca.crt` with the PEM contents of the Supabase CA certificate. Download it from **Supabase → Database → Settings → SSL Configuration**. Render mounts the file at `/etc/secrets/supabase-ca.crt`. Save and redeploy the API so the health check can use it. [Supabase SSL settings](https://supabase.com/docs/guides/platform/ssl-enforcement) · [Render secret files](https://render.com/docs/configure-environment-variables#secret-files)
2. Check the URLs assigned by Render. If either hostname differs, update the corresponding origin variable and redeploy its service. Save the frontend's actual HTTPS origin as **Site URL** in Supabase **Authentication → URL Configuration**. Allow the full `/auth/callback` and `/reset-password` URLs on that origin. Keep localhost entries for local development. [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
3. Open the frontend, sign in with a test account, and verify that Dashboard loads after a direct refresh. Verify the Google sign-in and password recovery redirects as well. The free API can take about a minute to wake after idling. [Render free instance behavior](https://render.com/docs/free#spinning-down-on-idle)

Keep the database URL in the API's Render settings. Render supplies `PORT`. The frontend's `VITE_` settings are public build inputs. The API accepts cross-origin browser reads from the configured frontend and still verifies Supabase tokens for private routes.

### Database migrations

The API uses the existing Supabase PostgreSQL database. Before releasing a schema change to `main`, review it and run `npm exec -- prisma migrate deploy` from `api/` with `DATABASE_URL` pointing to the intended Supabase session pooler. Check `npm exec -- prisma migrate status` afterward. The free Render service deploys the app against that migrated schema. GitHub Actions test migrations on disposable PostgreSQL.

[Supabase database connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Branching
feature/<module> → develop → main. A module is ready to merge when its spec acceptance criteria and CI checks pass.

The original [Render Blueprint](../render.yaml) records the first hosting configuration.
