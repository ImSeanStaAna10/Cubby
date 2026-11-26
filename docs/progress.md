# Project Progress

## Current status

- Module 0 Foundation is complete locally. The Express API checks PostgreSQL through Prisma, and the React shell provides Dashboard and Settings, desktop and mobile navigation, a cabinet mascot, and light and dark themes. [API setup](api-overview.md#foundation-health-check) · [Frontend decisions](architecture/decisions/ADR-002-foundation-frontend.md)
- Local formatting, lint, type checking, and production builds passed. All seven backend tests and three Chromium browser tests passed. The Vite development proxy returned HTTP 200 from the Express API against Supabase.
- [MVP acceptance criteria](acceptance-criteria.md) are drafted by module and checked against the feature scope, module roadmap, and draft ERD. The draft lists product decisions that still need confirmation.
- The [add-photo Mermaid flowchart](../diagrams/flowchart-add-photo.mmd) was reviewed. It uses labeled decisions and returns invalid files to image selection.

## Module 1 Authentication

- Complete locally. The public landing page introduces Cubby and offers email signup, login, and Google sign-in. Dashboard and Settings require a verified account. Signed-in users can change their password in Settings.
- Express verifies Supabase bearer tokens on [GET /api/auth/me](api-overview.md#current-account). The user verified the authenticated and unauthorized responses in Postman.
- The user verified live email signup, email confirmation, login, Google sign-in, and password recovery. The recovery test covered email delivery, opening the reset link in the same browser, and signing in with the new password.
- All 16 Vitest API tests and all 16 Chromium browser tests passed locally. API checks included a disposable PostgreSQL instance and a simulated database outage. Browser tests used fixtures for the auth flows and covered protected routes, signup and recovery errors, Change password, and the landing page.

## Module 1A Profile Personalization

- The profile API saves the display name, replaces or removes avatars, and scopes access to the verified Supabase account. The first Prisma migration adds `AppUser`.
- All 23 API tests passed with a disposable PostgreSQL instance and a Storage fixture. Prisma reported no difference between the migrated database and schema.
- The hosted database has the migration and all three avatar owner policies. A Postman upload exposed Prisma's default transaction wait on a fresh pooled connection. The rebuilt upload route returned HTTP 200 using the hosted database with a rolled-back test write and simulated Storage. All 23 API tests passed again.
- The user confirmed a live Postman avatar upload after the timeout fix.
- Settings now supports display name editing and avatar preview, upload, replacement, and removal. Dashboard greets the user by name, and Cubby's cartoon friend uses the avatar or initials as its head.
- The updated landing page lets visitors explore the items in a sample cabinet. Dashboard adds a profile shortcut and a wave from the Cubby characters that respects reduced motion. Settings gives separate space to the photo editor, theme choice, and account controls.
- All 20 Chromium tests passed with fixtures, including profile editing, interactive previews, keyboard navigation, and reduced motion. Landing, Dashboard, and Settings were checked at 320, 390, 768, 1024, and 1440 pixels.

## Next

1. Review Profile in the browser with the hosted project. Verify the saved photo and name appear on Dashboard after reload and complete the two-account Postman privacy check.
2. Draft the Module 2 Cabinets and Shelves spec after Profile. Resolve cabinet ownership and the related MVP and ERD decisions before implementation.

## Carried forward

- Images and AI Smart Add own the remaining add-photo flow details. Show a preview after validation, route AI timeouts and errors to manual entry, allow users to discard suggestions, and let users correct validation errors before retrying a save. The diagrams.net visual review can happen alongside those modules.

## Decision log

[Application stack](architecture/decisions/ADR-001-stack.md) · [Foundation frontend](architecture/decisions/ADR-002-foundation-frontend.md) · [Supabase Auth](architecture/decisions/ADR-003-supabase-auth.md) · [Private profile avatars](architecture/decisions/ADR-004-profile-avatars.md)
