# CI/CD Plan

## Continuous Integration
Start CI in the foundation module. Run checks on every pull request and push:
- Express API runs formatting, lint, TypeScript, the production build, and Vitest.
- React app runs formatting, lint, TypeScript, production build, and Playwright browser tests in [Web CI](../.github/workflows/web-ci.yml).
- FastAPI service: lint/type checks and tests once that service exists.
- Prisma validates the schema and applies migrations to a disposable PostgreSQL service before the health and profile integration tests in [API CI](../.github/workflows/api-ci.yml).
- Keep secrets out of the repository; use environment variables in CI and hosting.

## Continuous Deployment

Pull requests and branch pushes run GitHub Actions. A push or merge that updates `main` can release the affected Render services. Both services use **After CI Checks Pass**, so Render waits for GitHub checks on the new commit. A failing check blocks deployment. The services' root directories limit which changes trigger their builds. [Render auto-deploy settings](https://render.com/docs/deploys#configuring-auto-deploys) · [Render monorepo support](https://render.com/docs/monorepo-support)

### Configure the Docker API

Use a **Web Service** connected to the Cubby GitHub repository. If the service is still linked to the old Blueprint, set **Auto Sync → No** in the Blueprint's settings. To switch the current API service to Docker, open **Settings → Build → Source → Edit** and choose the Cubby repo and Docker runtime. The API Dockerfile builds the Node 24 app and serves it on Render's assigned port. [Blueprint sync settings](https://render.com/docs/infrastructure-as-code#disabling-automatic-sync) · [Render Docker setup](https://render.com/docs/docker#building-from-a-dockerfile)

| Setting | Value |
| --- | --- |
| Language | Docker |
| Branch | `main` |
| Region | Singapore |
| Root Directory | `api` |
| Dockerfile Path | `./Dockerfile` |
| Docker Build Context Directory | `.` |
| Docker Command | Leave blank to use the Dockerfile command |
| Auto-Deploy | After CI Checks Pass |

Choose **Free** as the instance type for a free deployment. In **Environment**, configure the four API variables listed below and add the `supabase-ca.crt` secret file. The Docker image reads the certificate at `/etc/secrets/supabase-ca.crt` at runtime. Use the API URL assigned by Render as the static site's `VITE_API_ORIGIN` and rebuild the site if the API URL changes. [Render free instances](https://render.com/docs/free) · [Docker runtime secrets](https://render.com/docs/docker-secrets#accessing-secret-files-at-runtime)

After a release goes live, check `/api/health` for HTTP `200` and `{"status":"ok"}`. For a config-only redeploy, choose **Deploys → Manual Deploy → Deploy latest commit**. [Render manual deploys](https://render.com/docs/deploys#manual-deploys)

### Deploy the React web app

In Render, create a **Static Site** from the Cubby repository. The deployed frontend is `https://cubby-my-personal-cabinet.onrender.com`. [Render static sites](https://render.com/docs/static-sites)

| Setting | Value |
| --- | --- |
| Branch | `main` |
| Root Directory | `web` |
| Auto-Deploy | After CI Checks Pass |
| Build Command | `npm ci --include=dev && npm run build` |
| Publish Directory | `dist` |
| `NODE_VERSION` | `24.x` |
| `SKIP_INSTALL_DEPS` | `true` |

Set the three `VITE_` variables below before building. In **Redirects/Rewrites**, add a **Rewrite** from `/*` to `/index.html` so React can handle direct navigation to routes such as `/dashboard` and `/auth/callback`. [Render rewrites](https://render.com/docs/redirects-rewrites)

Vite gives each file in `/assets/` a name that changes with its content. In **Headers**, add the path `/assets/*` with `Cache-Control` set to `public, max-age=31536000, immutable` so returning visitors reuse those files instead of checking each one. Keep the default for other paths so new releases appear right away. [Render response headers](https://render.com/docs/static-site-headers)

Hosted builds hide Cubby Bot and Smart Add by default. Deploy and verify FastAPI and Cloudflare inference, then configure the Express service and rebuild the frontend with the Cloudflare provider setting. Local development enables both AI controls by default. [AI deployment guide](cubby-bot-deploy.md)

### Environment variables and TLS

| Service | Variable | Value |
| --- | --- | --- |
| API | `DATABASE_URL` | Supabase PostgreSQL **Session pooler** connection URL, on port `5432`. Percent-encode special characters in the password and append `?sslmode=verify-full&sslrootcert=/etc/secrets/supabase-ca.crt` to the base URL. |
| API | `SUPABASE_URL` | Supabase project URL |
| API | `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| API | `WEB_ORIGIN` | `https://cubby-my-personal-cabinet.onrender.com` |
| Web | `VITE_API_ORIGIN` | `https://cubby-personal-digital-cabinet.onrender.com` |
| Web | `VITE_SUPABASE_URL` | Same Supabase project URL used by the API |
| Web | `VITE_SUPABASE_PUBLISHABLE_KEY` | Same Supabase publishable key used by the API |

1. On the API service, open **Environment → Secret Files** and add `supabase-ca.crt` with the PEM contents of the Supabase CA certificate. Download it from **Supabase → Database → Settings → SSL Configuration**. Render mounts the file at `/etc/secrets/supabase-ca.crt`. Save and redeploy the API so the health check can use it. [Supabase SSL settings](https://supabase.com/docs/guides/platform/ssl-enforcement) · [Render secret files](https://render.com/docs/configure-environment-variables#secret-files)
2. Set the API's `WEB_ORIGIN` to the actual frontend HTTPS origin and deploy the API with that value. Save that frontend origin as **Site URL** in Supabase **Authentication → URL Configuration**. Allow the full `/auth/callback` and `/reset-password` URLs on that origin. Keep localhost entries for local development. [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
3. Open the frontend, sign in with a test account, and verify that Dashboard loads after a direct refresh. Verify the Google sign-in and password recovery redirects as well. The free API can take about a minute to wake after idling. [Render free instance behavior](https://render.com/docs/free#spinning-down-on-idle)

Keep the database URL in the API's Render settings. Render supplies `PORT`. The frontend's `VITE_` settings are public build inputs. The API accepts cross-origin browser reads from the configured frontend and still verifies Supabase tokens for private routes.

### Database migrations

The API uses the existing Supabase PostgreSQL database. Before releasing a schema change to `main`, review it and run `npm exec -- prisma migrate deploy` from `api/` with `DATABASE_URL` pointing to the intended Supabase session pooler. Check `npm exec -- prisma migrate status` afterward. The free Render service deploys the app against that migrated schema. GitHub Actions test migrations on disposable PostgreSQL.

Before the first Images release, also apply [the private entry-images bucket and owner policies](../api/supabase/entry-image-policies.sql) to the same Supabase project.

[Supabase database connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Branching
feature/<module> → develop → main. A module is ready to merge when its spec acceptance criteria and CI checks pass.
