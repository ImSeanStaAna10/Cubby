# ADR-002 Foundation frontend

## Status

Implemented in Module 0.

## Decisions

- The React app lives in `web/`. React Router serves the public landing page at `/` and protects the Dashboard at `/dashboard` and Settings at `/settings`.
- The first visit uses the browser's color preference. React context shares the selected theme across routes. The browser remembers a chosen theme for later visits and follows the device setting until then. A short script in `index.html` applies it before the first paint.
- The public porch, password recovery, and signed-in Room reuse the same pair of responsive cottage scenes. Dedicated account routes defer the illustration while the form remains immediately accessible on phones. Shared room signs, trim, and surface tokens give the app a warm daylight palette and a navy-and-lantern night palette. The landing interactions use local view state and support keyboard and reduced-motion settings.
- The Room gives the cottage and valley a wide porch scene with a sign for directions. Cabinet, Search, Trash, and Settings frame the current landscape beside their controls and above them on phones. The landing page leaves space for the landscape between the cottage and the account panel. These windows reuse the selected background asset and keep controls on solid surfaces.
- Vite forwards `/api` to Express at `http://127.0.0.1:3000` during local development and preview. Set `CUBBY_API_TARGET` in the Vite process environment to use another local Express port.
- Modules that fetch server data will use a shared Axios client and TanStack Query through the Express API.

## Verification

Playwright covers desktop and mobile routes, theme controls, and keyboard focus. The Foundation integration check passed through Vite, Express, and Supabase.
