# ADR-002 Foundation frontend

## Status

Implemented in Module 0.

## Decisions

- The React app lives in `web/`. React Router serves the public landing page at `/` and protects the Dashboard at `/dashboard` and Settings at `/settings`.
- The first visit uses the browser's color preference. React context shares the selected theme across routes, and session storage keeps it through reloads in the same browser tab.
- Vite forwards `/api` to Express at `http://127.0.0.1:3000` during local development and preview. Set `CUBBY_API_TARGET` in the Vite process environment to use another local Express port.
- Modules that fetch server data will use a shared Axios client and TanStack Query through the Express API.

## Verification

Playwright covers desktop and mobile routes, theme controls, and keyboard focus. The Foundation integration check passed through Vite, Express, and Supabase.
