# ADR-003 Supabase Auth

## Status

Accepted 2026-11-27.

## Decision

- Supabase Auth owns passwords, identity verification, and sessions. The Module 1 scope includes email/password, password recovery, and Google as a sign-in option.
- Express verifies the bearer access token against the configured Supabase project. The first route, `GET /api/auth/me`, uses `getUser(token)` and returns the confirmed account ID and email. A confirmed token is reused for up to 30 seconds, and other checks depend on Supabase Auth availability. [Session and token decision](ADR-018-ux-performance.md)
- Express retains ownership checks for private Cubby resources. Prisma continues to access Cubby data. The Cubby profile model and migration follow in a separate slice that can use the Supabase user ID as the identity key.

- React uses the Supabase SDK for email/password signup, login, and sign-out. Signup confirmation returns through `/auth/callback` using PKCE.
- Log in and Sign up offer Google OAuth through Supabase. The browser uses the same PKCE callback at `/auth/callback` as signup confirmation. Google sessions use the same Express account check before private screens open. Supabase stores the Google OAuth client secret.
- React requests a recovery email through Supabase and lets the SDK exchange the PKCE code at `/reset-password`. Cubby keeps the password form tied to the recovery session and signs out that browser after saving the new password. Add the reset URL alongside the signup callback in the Supabase redirect allowlist.
- Signed-in users can change their password in Settings. React verifies the current credentials with a temporary, non-persisted Supabase session, then updates the password through the active session and revokes the temporary session.
- TanStack Query and Axios fetch the verified account through Express before rendering Dashboard or Settings. The query uses a separate cache key for each sign-in and keeps it when Supabase refreshes the token. Sign-out clears the current Supabase session.

## Verification

The API tests cover confirmed users, missing or rejected tokens, ineligible accounts, and unavailable authentication. Browser tests cover email login, signup confirmation, an expired link, sign-out, protected navigation, and API retry. The user verified live signup confirmation. Browser tests with fixtures cover password recovery and signing in after a reset. Browser tests with fixtures cover the Google PKCE callback, account verification, and cancellation. The configured Supabase project reaches the live Google sign-in screen with the expected Supabase callback. The user confirmed that live Google sign-in works in Cubby. The user also verified live recovery email delivery, the reset link, and sign-in with the new password.
