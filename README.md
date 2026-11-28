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

For hosting, the [Render deployment guide](docs/ci-cd.md#deploy-the-api-manually) covers the API Docker settings, frontend origins, and Supabase TLS configuration.

### Email and password

Use the same Supabase project URL and publishable key in `api/.env` and `web/.env.local`. The API reads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The web app reads the corresponding `VITE_` variables from [the web environment example](web/.env.example).

Open the [Cubby landing page](http://localhost:5173/) and use its Log in or Sign up panel. The forms also have direct links at [Login](http://localhost:5173/login) and [Signup](http://localhost:5173/signup). A verified session opens the Dashboard at `/dashboard`. For local signup, add `http://localhost:5173/auth/callback` to the redirect URLs in **Supabase → Authentication → URL Configuration**. When using a different local origin, allow the callback for that exact origin. PKCE can start a session in the browser that initiated signup. Users who confirm in a different browser can open Cubby and sign in with their confirmed account.

### Password recovery

Add `http://localhost:5173/reset-password` to the project's [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls). Use the exact Vite origin if it differs. Choose **Forgot password?** while signed out. Request a reset email for a test account and open the link in the same browser. Save the new password, then sign in again. The old password should be rejected and the new one should open Dashboard.

### Change password

While signed in, open **Settings → Account → Change password**. Enter the current password and confirm the new password. Use the new password the next time you sign in.

### Google sign-in

Enable Google under **Supabase → Authentication → Sign In / Providers** using the Client ID and Client Secret from a Google OAuth Web application. In Google Cloud, add the Supabase callback shown on the provider page as an authorized redirect URI. In Supabase, allow Cubby's callback URL, `http://localhost:5173/auth/callback` when running locally. Enter the client secret in Supabase. [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

Choose **Continue with Google** from Log in or Sign up. Complete Google's consent screen and verify that Cubby opens Dashboard after checking the account.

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
