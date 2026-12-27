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
- The public landing page shares the Cabinet Room's responsive daylight and night artwork. Visitors can knock to greet Cubby and select sample cabinet items directly from the preview before signing in. The sign-in panel stays beside the scene on desktop and stacks below it on phones. The greeting respects reduced motion.
- The landing page groups the cottage and sign-in in one welcome section. The sample cabinet and four-item shelf sorting game share an aligned row below on desktop and stack on phones. Visitors can play and restart before signing in, with touch, keyboard, and reduced-motion support.
- Dedicated sign-in and signup routes put the form first on mobile. Password recovery shares the day and night cottage artwork. Completing the shelf game offers a signup link alongside replay.

## Module 1A Profile Personalization

- The profile API saves the display name, replaces or removes avatars, and scopes access to the verified Supabase account. The first Prisma migration adds `AppUser`.
- All 23 API tests passed with a disposable PostgreSQL instance and a Storage fixture. Prisma reported no difference between the migrated database and schema.
- The hosted database has the migration and all three avatar owner policies. A Postman upload exposed Prisma's default transaction wait on a fresh pooled connection. The rebuilt upload route returned HTTP 200 using the hosted database with a rolled-back test write and simulated Storage. All 23 API tests passed again.
- The user confirmed a live Postman avatar upload after the timeout fix.
- Settings now supports display name editing and avatar preview, upload, replacement, and removal. Dashboard greets the user by name, and Cubby's cartoon friend uses the avatar or initials as its head.
- The user confirmed that the saved name and avatar still appear on Dashboard after reloading the app with the hosted project.
- The user confirmed that two signed-in accounts returned distinct profiles from `GET /api/profile` in Postman against the hosted project. Module 1A is complete.
- The updated landing page lets visitors explore the items in a sample cabinet. Dashboard adds a profile shortcut and a wave from the Cubby characters that respects reduced motion. Settings gives separate space to the photo editor, theme choice, and account controls.
- All 20 Chromium tests passed with fixtures, including profile editing, interactive previews, keyboard navigation, and reduced motion. Landing, Dashboard, and Settings were checked at 320, 390, 768, 1024, and 1440 pixels.

## Module 2 Cabinets and Shelves

- The backend implements owner-scoped cabinet and shelf operations, shelf ordering, and cabinet Trash, restore, and permanent deletion. The existing AppUser migration is unchanged. The new migration creates both tables with row-level security enabled. [API contract](api-overview.md#cabinets-shelves-and-trash)
- Both migrations applied to disposable PostgreSQL 17 with no schema drift. All 27 Vitest API tests passed, including cross-account access checks, invalid shelf ordering, and concurrent restore and permanent deletion.
- The Cabinet and Shelf migration applied to hosted Supabase. Both tables have row-level security enabled. The updated local API returned `200` from health against Supabase and `401` from the cabinet and Trash lists without a token.
- The user confirmed that the hosted Postman endpoints worked during backend review.
- Dashboard now lists and creates personalized cabinets. The cabinet screen supports editing and shelf creation, renaming, ordering, and deletion. Trash supports restore and confirmed permanent deletion. The frontend scopes TanStack Query data to the current account and session.
- All 24 Chromium tests passed with fixtures. The Module 2 flows ran at 1440px in light mode and 320px in dark mode, including reload, keyboard controls, and error recovery. The Vite proxy reached the hosted database through the local API.
- Cabinet customization now includes illustrated cabinet doors and drawers, three finishes, four sticker positions, and an optional framed photo. Both the hosted decoration migration and the private Storage bucket with owner policies were applied. All 30 Vitest API tests passed on disposable PostgreSQL with no schema drift. [Photo API](api-overview.md#cabinets-shelves-and-trash)
- All 25 Chromium tests passed. The decoration test covers 320px editing, reloading the saved finish and stickers, restoring the framed photo from Trash, and removing it. The updated photo route requires authentication through both local API ports and the Vite proxy.
- The frontend now opens the illustrated cabinet doors to reveal the saved shelves and their controls. Decorative props preview where future entries will sit. Dashboard, navigation, Settings, Trash, and the public cabinet preview share tactile controls and light and dark styling. Motion honors the reduced-motion setting.
- Dashboard, Cabinet, Trash, and Settings load in separate route chunks. The initial application JavaScript went from 134.60 kB to 123.52 kB gzip in the local production build. Cabinet data stays fresh in memory for 30 seconds and unused queries expire after two minutes. The frontend drops old account and session caches, and shelf requests start when the cabinet opens.
- The final checks passed with 25 Chromium tests and 30 API tests. The browser suite verifies keyboard opening and closing, saved shelf order, light and dark layouts, 320px mobile, and a single shelf request across close and reopen.
- The Cabinet room now centers the furniture collection on a physical display shelf and sets Cubby and the profile character in a window nook. A compact toolbar replaces the desktop sidebar, and mobile keeps a bottom dock. Room surfaces, sign-in, Settings, and Trash use solid colors and outlines. Patterned CSS is limited to the cabinet materials and illustrated props.
- The room redesign passed the 25-test Chromium suite, and the final spacing pass passed 12 focused browser tests. Desktop light mode and narrow dark mode were also checked with populated cabinet fixtures.
- Open cabinet labels now open shelf previews. Complete HTTP(S) shelf labels show a readable title, destination, and new-tab link. All 27 Chromium tests passed, including opening a fixture link from the cabinet after reload. The preview was checked at 320px in dark mode.
- Shelf selection now highlights the shelf and shows details beside the cabinet on desktop and in a bottom sheet on mobile. **Customize** groups design and framed photo controls. Trash offers **Undo** on arrival through the existing restore endpoint. The production build, lint, formatting, and all 27 Chromium tests passed. The browser suite checks keyboard focus, the 320px dark layout, and retrying a failed Undo.

## Module 3 Entries · Bookmarks

- The bookmark API supports shelf lists, detail, create, edit, and individual Trash, restore, and permanent deletion. It validates HTTP(S) URLs and derives the hostname from the saved URL. The owner is scoped through the shelf and its cabinet. [API contract and Postman example](api-overview.md#bookmarks-and-entry-trash)
- Bookmark Trash preserves the original shelf and respects cabinet Trash. Standalone shelf deletion requires a shelf with zero entries. Permanent cabinet deletion removes its bookmark records. [Bookmark model and Trash decision](architecture/decisions/ADR-007-bookmark-entries.md)
- All four migrations applied on disposable PostgreSQL 17 with no Prisma schema drift. Both new tables have row-level security enabled. The API build and all 36 Vitest tests passed, including six bookmark cases for persistence, validation, ownership, Trash, and concurrent writes.
- The bookmark migration applied to hosted Supabase, and both new tables have row-level security enabled. The updated local API returned `200` for health and `401` for signed-out bookmark requests through the Vite proxy.
- A selected shelf shows its saved links and Add link controls in the desktop panel or mobile bottom sheet. The shared Trash view can restore and permanently delete individual bookmarks. Bookmark queries use account and session keys, and cabinet Trash actions refresh bookmark visibility.
- The web build, lint, formatting, and all 29 Chromium tests passed. The fixture tests cover desktop light mode and 320px dark mode, save and edit after validation errors, reload, new-tab navigation, keyboard focus, and bookmark Trash.
- The signed-in UI smoke test against hosted Supabase verified invalid URL feedback, preservation of the form draft, save, edit persistence after reload, move to Trash, and restore to the original shelf. One cabinet read succeeded after retry. The restored test bookmark is in the disposable `Bookmark smoke test 2042` cabinet.

## Module 3 Entries · Notes

- The entry API supports note create, detail, edit, Trash, restore, and permanent deletion. Notes reuse the entry description for plain text with preserved line breaks. Validation errors identify the title or body field and preserve the saved note.
- The active shelf and Trash lists accept `type=note` and default to bookmarks. Notes inherit ownership and Trash state through their shelf and cabinet. A shelf containing an active or trashed note remains occupied. [API contract and Postman example](api-overview.md#notes)
- All five migrations applied to disposable PostgreSQL 17 with no Prisma schema drift. All 40 Vitest tests passed, including four for Notes and the existing bookmark cases. The API build, lint, formatting, and OpenAPI reference checks also passed.
- The Notes enum migration applied to hosted Supabase. Prisma reports the schema is up to date. The refreshed local API returns `200` for health and the Vite proxy returns `401` for signed-out Notes requests.
- The selected shelf shows notes alongside saved links in the desktop panel and mobile bottom sheet. Notes can be read, edited, moved to Trash, restored to their shelf, or permanently deleted after confirmation. Note and bookmark query keys separate entry types within the signed-in account and session.
- The web build, lint, formatting, and all 31 Chromium tests passed. The Notes cases cover 1440px light mode and 320px dark mode, multiline text after reload, validation with the draft intact, keyboard focus, and Trash recovery and deletion.
- The user confirmed that the live Notes check passed. The Notes slice is complete.

## Module 3 Entries · Movies & Series

- A shelf can now save movies and series with watch status, optional description, an optional movie-page URL, and a poster. The owner can paste an HTTPS poster URL or use **Find poster** to fill the field from available page metadata. Cards use a film icon when the image is absent or fails to load. [Movies & Series spec](entry-movies-spec.md) · [Poster decision](architecture/decisions/ADR-008-movie-posters.md)
- Movies and series use the existing owner-scoped entry and Trash routes. The sixth migration applied to disposable PostgreSQL 17 with no Prisma schema drift and to hosted Supabase. The refreshed local API returned health `200` and signed-out preview `401` through Vite. [API examples](api-overview.md#movies--series)
- All 42 Vitest and 32 Playwright tests passed. The 320px browser test verifies lookup, fallback, manual replacement, image rendering after reload, watch status editing, and restore. The live lookup returned posters for sample Rotten Tomatoes and TMDB pages.

## Module 3 Entries · Physical Items

- The entry API supports saving, reading, editing, and trashing physical items. Quantity is a positive whole number. Condition is required plain text up to 80 characters. Invalid edits preserve the previous values. [Physical Items spec](entry-physical-items-spec.md) · [API and Postman examples](api-overview.md#physical-items)
- Physical items use the existing owner-scoped entry routes and retain their original shelf through Trash and restore. Individual and cabinet Trash behavior follows the other entry types.
- The seventh migration applied to disposable PostgreSQL 17 with no schema drift, and row-level security was verified on `physical_item_details`. All 45 Vitest tests passed, including three for the new type. The API build, lint, formatting, and OpenAPI reference checks passed.
- The hosted Supabase migration applied successfully. The refreshed local API returned `200` for health and `401` for signed-out Physical Items requests through Vite.
- The shelf editor saves and edits quantity and condition, and shared Trash restores an item to its original shelf or permanently deletes it after confirmation. All 33 Playwright tests passed. The new 320px dark-mode test covers validation recovery, persistence after reload, restore, and permanent deletion. The web build, lint, and formatting checks passed.

## Module 3 Entries · Organization

- Module 3 implementation is complete across the four manual entry types. The additional signed-in checks against hosted Supabase are listed below.
- **Add Anything** opens the link, note, movie or series, or physical-item editor. Owners can assign an optional category and up to 12 tags, combine type and label filters within the selected shelf, and move an entry to another active shelf they own. Entries retain their details and labels when moved or restored. [Spec](entry-organization-spec.md) · [API and Postman examples](api-overview.md#entry-organization)
- The eighth migration adds account-private labels. It applied on disposable PostgreSQL 17 with no schema drift and on hosted Supabase. Prisma reports the hosted schema is up to date, and row-level security was verified on all three new tables. Both local API ports and the Vite proxy returned `200` for health and `401` for the signed-out labels endpoint.
- The API build, lint, formatting, and all 47 Vitest tests passed. The new tests cover label reuse and ownership, combined filters, cross-cabinet moves, and restore to the new shelf.
- All 34 Playwright tests passed with fixtures. The organizer flow covers adding a note from **Add Anything**, saving and filtering labels, the no-match state, and moving the note from one cabinet to another. It checks the 320px dark layout and the desktop shelf panel.
- The shelf panel now keeps **Add Anything**, entry types, and filters in reach as results scroll. All groups saved items by type, applied category and tag filters can be removed individually, and each card groups editing, labels and moving, and Trash behind a single action menu. [Shelf browsing criteria](entry-organization-spec.md#shelf-browsing)
- The production build, type check, lint, and formatting checks passed. All 35 Playwright cases passed across the full suite and a focused organizer rerun. The shelf checks cover scrolling at 1440px and 320px, keyboard navigation, dismissing menus, and removable filters.

## Module 4 Images

- **Add Anything → Image** supports a local file or mobile camera, a preview, and manual entry details. A shelf's Images tab reopens saved photos and screenshots. Users can edit metadata, filter, move, and restore image entries through the shared controls. [Images spec](entry-images-spec.md)
- The API stores normalized WebP files in a private Supabase bucket and issues five-minute signed URLs for active entries. PostgreSQL stores the object path and metadata. Entry and cabinet Trash preserve the image, and a failed permanent deletion can be retried. [API and Postman examples](api-overview.md#images) · [Storage decision](architecture/decisions/ADR-011-private-entry-images.md)
- The ninth migration applied to disposable PostgreSQL 17 with no schema drift. All 51 Vitest and 36 Playwright tests passed. The 320px Chromium flow verified file validation, preview, retry after a Storage error, reload, and restore.

## Frontend polish before Module 5

- The local UI now uses an illustrated workshop across sign-in and the cabinet room. Cabinets can switch between the illustrated room and a compact list. The shared navigation gives direct access to Room, Trash, and Settings.
- The cabinet workbench keeps shelves and customization alongside the selected shelf on desktop. The image editor pairs the preview with details on wide screens and keeps Save accessible while scrolling. Settings and Trash group their controls for each task.
- The shared header and favicon use the Cubby mascot. Room view uses larger illustrated cabinet cards that adapt to the available space. Trash hides empty groups in All, supports keyboard-accessible type filters, and keeps Restore and Delete permanently distinct.
- Cabinet Room and Trash share spacing and panel styles. Gallery actions sit together, mobile Trash filters use a fixed three-column layout, and the profile character waves to Cubby on demand. The reply stays readable with reduced motion enabled.
- Cabinet Detail groups management actions in the header and puts the door control below the artwork. The user's avatar and Cubby wave there on demand. Shelf details stay beside the cabinet on desktop and use a full-width sheet on small phones.
- Open cabinets render saved entries as illustrated objects using the existing shelf queries. Objects lead to their inventory rows, and the shelf picker and compartment controls make larger cabinets browsable.
- The shelf drawer integrates the shelf picker in its header, uses file dividers for entry types, and places bookmark actions beside the title. The active wardrobe object and focused inventory row share a visible highlight.
- Dark mode uses charcoal surfaces with lavender selection and brass controls. Cabinet doors, shelf objects, and the drawer use short transform and opacity animations with reduced-motion support. The desktop cabinet keeps its position and width when a shelf opens.
- Shelf inventory has a desktop shelf index with search for larger cabinets. The drawer uses collapsible, type-labeled dividers that show entry counts and preserve keyboard navigation.
- The app uses a painted farm for light mode and a starry countryside for dark mode. Portrait WebP crops reduce download size on phones, and theme changes keep text and controls on readable surfaces.
- Room, Cabinet, Trash, and Settings share banner spacing, panel colors, and a header theme switch. Settings previews use the same farm and night art. Cabinet tiles light up on hover or focus, and small animations for the drawer, tool menus, and navigation respect reduced motion.
- The inventory drawer and mobile sheet add Previous and Next to the shelf picker. Both show the shelf position and preserve keyboard focus when switching shelves.
- Room and Trash fetch cabinets six at a time. Mobile uses dropdowns for display mode, Trash type, and shelf entry type, and loads illustrated objects only for the compartment on screen. Returning from a cabinet restores the Room page and display mode when cached.
- Cabinet, shelf, and entry browsing data stays fresh for two minutes and in memory for up to ten minutes while unused. The Room record renders a cabinet shell while the first detail request runs. Edits update the cached record, Trash removes the cached active cabinet, and signed URLs keep their separate refresh settings.
- All 39 Playwright feature checks passed locally. The checks cover the wardrobe shortcuts and shelf picker, keyboard focus, the on-demand wave, reduced motion, cabinet and entry flows, and image uploads with fixtures. Desktop and mobile screenshots also passed visual review.

## Module 5 AI Smart Add

- The approved spec lets users review suggestions individually and apply extracted text or summaries to Description. [Spec](ai-smart-add-spec.md) · [Decision](architecture/decisions/ADR-012-reviewable-image-analysis.md)
- The Express analysis endpoint validates the selected image and sends a normalized WebP to FastAPI. FastAPI validates structured suggestions and handles empty results and upstream failures. The analysis path has no database or Storage writes and keeps the existing image-save contract. [API contract and Postman steps](api-overview.md#ai-smart-add)
- The API build, lint, and formatting checks for changed files passed. All 55 Vitest tests passed against disposable PostgreSQL 17, and all four FastAPI tests passed with a mocked OpenAI provider. The hosted provider smoke test is pending service configuration. The API-wide formatter still flags 11 pre-existing files.
- The image editor has an optional **Analyze image** action and editable suggestions that can be applied or discarded one at a time. Extracted text and summaries can be appended to Description within its existing limit. Users can keep editing and save manually during analysis, when it fails, or when no suggestions are available.
- The local Express-to-FastAPI smoke test forwarded a normalized image and returned suggestions using a mocked OpenAI response. All 42 Playwright tests passed. The desktop and 320px browser checks verify per-field review, save retry, and rejection of late results after selecting another image.
- Smart Add now uses Gemini 3.1 Flash-Lite for free-tier testing with non-sensitive sample images. All four FastAPI tests and four focused Express tests passed, including rejected uploads, upstream quota exhaustion, invalid output, and timeout. All 42 Playwright tests passed again with the Gemini disclosure. [Google's unpaid service terms](https://aistudio.google.com/docs/terms#unpaid-services)
- The local Express route returned `200` through FastAPI and the live Gemini API with fixture authentication and a synthetic shelf plan. Gemini transcribed both inventory lines and returned title, category, tags, and summary suggestions. The test performed no database or Storage operations. Smart Add is still local.

## Module 5A Cubby Bot

- The backend now accepts a command, pasted link or text, and an optional image. It returns one proposed action and resolves matching entries or shelves within the current account. Existing entry endpoints will apply confirmed changes. Planning does not save chat history, entries, or images. [Spec](cubby-bot-spec.md) · [API contract](api-overview.md#cubby-bot) · [Decision](architecture/decisions/ADR-013-cubby-bot-plans.md)
- The API build and lint passed, along with seven focused Express tests and seven FastAPI tests across Smart Add and Cubby Bot. A synthetic Taglish move command returned `200` through Express, FastAPI, and live Gemini with fixture authentication and inventory matches. The local Vite proxy returned `401` without authentication.
- The signed-in workspace now has a floating Cubby mascot button that opens an on-demand desktop chat panel or mobile bottom sheet. It accepts dropped and pasted content, preserves drafts on errors, shows matches and editable proposals, and asks for confirmation before changing entries. Search results open the matching shelf. All 45 Playwright tests passed, including keyboard focus, link and image drops, save retry, a choice between duplicate titles, and a 320px dark-mode layout. All 58 API tests passed on disposable PostgreSQL 17, including saving optional labels with a new entry in one transaction.

## Workspace performance

- The browser now ships Supabase Auth without the full SDK and preserves the existing project session and PKCE storage keys. The Supabase chunk dropped from 56.22 kB to 23.07 kB gzip in Vite's production build. The workspace shell and password recovery now load on demand.
- The cabinet illustration requests a compact list of up to four objects once per visible shelf. Previously it loaded all five entry-type lists. The inventory still fetches full results when opened. Creation, editing, moves, Trash, and restore invalidate the affected previews. The API suite passed 59 tests on disposable PostgreSQL 17, including preview limits and ownership. All 45 browser tests passed, including request counts and reuse when returning to a cabinet. [API contract](api-overview.md#cabinets-shelves-and-trash) · [Decision](architecture/decisions/ADR-014-workspace-performance.md)
- Cubby Bot and Smart Add stay available locally. The Render build exposes the AI controls only after an explicit opt-in for a configured hosted provider. [Deployment guide](ci-cd.md)

## Hosted AI for Cubby Bot and Smart Add

- The approved $0 hosting plan runs FastAPI on Render Free and calls Cloudflare Workers AI directly for text and vision. The AI routes preserve the existing request and success shapes and report usage limits with a manual fallback. [Deployment runbook](cubby-bot-deploy.md) · [Decision](architecture/decisions/ADR-015-hosted-ai-provider.md)
- All 11 FastAPI tests passed with fixture responses, including provider selection, authenticated text and image requests, quota exhaustion, and invalid results. GitHub API and Web CI passed on the integration commit.
- Local FastAPI returned `200` for a synthetic Taglish move command, a pasted bookmark link, and a generated WebP screenshot through live Cloudflare inference. It found both inventory lines in the image, and it returned `401` to a request without a service token. The three model calls took about 12 to 25 seconds.
- Render deployed the Free FastAPI service, Express, and the frontend from `094513a`. Hosted FastAPI returned `200` for a synthetic Taglish bookmark draft and read both inventory lines in the sample WebP. Express health returned `200` and both public AI routes returned `401` without a user session. An Express fixture with authenticated test context also returned a reviewable bookmark draft through hosted FastAPI. The deployed dashboard serves the Cubby Bot launcher and Cloudflare disclosures for both AI tools.

## Render deployment setup

- Render settings are managed in the dashboard. Both services release from `main` after GitHub checks pass. The API builds the repository's Dockerfile and uses the existing Supabase database. [Deployment guide](ci-cd.md) · [Hosting decision](architecture/decisions/ADR-010-render-deployment.md)
- The hosted frontend build includes its configured API origin. All 35 browser tests passed with fixtures. The existing Supabase session pooler passed a certificate-verified TLS check and reported all eight migrations applied.
- Prisma was patched to 7.10.1 and its config package uses a patched Effect dependency. The API runtime dependency audit reported zero vulnerabilities.
- The API now has a Node 24 Docker image for manual Render deploys from `main`. The Linux build passed. The container returned `200` and `503` for the disposable database health checks, and `200` against Supabase with verified TLS through the Render certificate path.

## Frontend visual refresh

- The sign-in page pairs the illustrated cabinet sample with a matching account panel. Room view displays each row of cabinets on a shared ledge, and the compact welcome scene keeps Cubby and the profile character together.
- Cabinet detail, shelf inventory, Trash, Settings, and Cubby Bot share a warm paper and navy palette, clearer active controls, and serif headings. The light farm and dark countryside backgrounds use the existing assets. Settings has a desktop section index and mobile shortcuts.
- Mobile spacing leaves room for the floating bot and bottom navigation. The revised layouts keep the existing entry actions, confirmation flows, cached data, and reduced-motion support.
- The production build, lint, changed-file formatting, and all 45 Playwright tests passed. Browser snapshots cover sign-in, Room, open cabinet inventory, Trash, Settings, and Cubby Bot in desktop light mode and mobile dark mode.
- The typography uses self-hosted Bricolage Grotesque for the Cubby wordmark and major headings, with DM Sans for body text and controls. The illustrated mascot opens Cubby Bot from a floating button. On narrow phones the mascot sits beside the bottom navigation with a chat badge. Desktop and 320px dark-mode checks confirmed layout, tap and keyboard activation, focus restoration, and reduced-motion behavior. [Typography guide](design-system.md#typography) · [Cubby Bot spec](cubby-bot-spec.md)
- The production build, lint, changed-file formatting, and all 48 Playwright tests passed after the typography and mascot changes.
- The Room opens on a wide porch scene with a compact welcome sign. Cabinet, Search, Trash, and Settings frame the shared landscape in their headers, and the landing page leaves more of the scenery in view around the form. Portrait screens reuse the existing WebP crops.

## Module 6 Search

- `GET /api/entries/search` searches the signed-in account's active entries by title or description. It combines cabinet, shelf, category, tag, and type filters with sorting and pagination. Each result identifies its cabinet and shelf. [Search spec](search-spec.md) · [API and Postman guide](api-overview.md#collection-search)
- All 63 API tests passed against disposable PostgreSQL 17, including four cases for Search. Build, lint, Prisma schema validation, OpenAPI reference checks, and formatting of the changed API files passed. The full API formatting check reported seven pre-existing failures in files outside this change.
- PostgreSQL used the existing entry index for a 32,500-entry test collection. Measured first-page execution was 1.9–2.4 ms on that local fixture. [Search decision](architecture/decisions/ADR-016-collection-search.md)
- The signed-in navigation includes a Search screen with collapsible mobile filters, sorting, and pagination. Searches reuse cached pages and refresh after relevant writes. Back restores the search and page. Result links open and focus the selected entry, including entries beyond the first shelf page.
- All 48 Playwright tests passed. Search coverage includes signed-out access, keyboard submission, filter combinations, retry, cached pagination, and opening and editing a result beyond the first shelf page. The production build, lint, and formatting of changed frontend files passed. The full web formatting check reported three pre-existing failures in files outside this change.

## Module 7 Analytics

- `GET /api/analytics/summary` returns active cabinet, shelf, and entry totals, type and category breakdowns, and the five newest entries. All reads use a repeatable-read snapshot scoped to the signed-in owner. [Analytics spec](analytics-spec.md) · [API and Postman guide](api-overview.md#collection-analytics)
- All 67 Vitest API tests passed with disposable PostgreSQL 17, including four Analytics tests for authentication, exact totals, Trash and restore, and a write during a summary request. The API build, lint, formatting, Prisma validation, and OpenAPI reference checks passed.
- The summary reused existing indexes on a 32,500-entry test fixture. [Analytics decision](architecture/decisions/ADR-017-collection-analytics.md)
- The signed-in Dashboard shows cabinet, shelf, and saved-entry totals, up to five recent entries that open directly on their shelves, and labeled breakdowns by entry type and category. Categories beyond the first five are expandable, with Uncategorized always visible when applicable.
- The overview reuses the account-scoped browsing cache and refreshes after relevant cabinet, shelf, and entry changes. An empty account shows zero totals, and an independent retry lets the user keep browsing cabinets if the summary fails.
- All 50 Playwright tests passed. Analytics coverage includes labeled counts, keyboard navigation to the saved entry, cache reuse, refresh after Trash, and recovery from an outage on a 320 px dark viewport. The production build, lint, type checking, and formatting of changed frontend files passed.
- The Collection overview now uses a cottage layout with Cubby in the window, window frames for the totals, a mailbox for recently added entries, and shelves for the breakdowns. The layout stacks on narrow screens and respects reduced motion.
- The Room opens on an illustrated cottage with a keyboard-accessible door to the cabinet gallery, a profile companion, and shortcuts to Search and the overview. Entry types and named categories link to a filtered Search that survives reload. A newly saved entry gets a brief mailbox animation on return to the Dashboard when motion is enabled.
- The cottage has matched daylight and starry-night scenes. The Room loads one responsive scene per selected theme, uses signposts for Search and the overview, and animates the doorway and destination headings only when motion is enabled.
- Release verification passed all 51 Playwright tests and 67 Vitest API tests against a fresh PostgreSQL 17 database. The visual review covered the desktop night scene and 320 px daylight scene, and the browser test verified responsive image selection, theme persistence, and keyboard navigation from the cottage.

## Workspace UX and performance

- This cross-module slice makes Cubby quicker to reach and use before Module 8. The API contract and database schema are unchanged. [Spec](ux-performance-spec.md) · [Decision](architecture/decisions/ADR-018-ux-performance.md)
- The Room opens with the first row of cabinets in view on a laptop. The cottage scene is shorter, paging and display controls share the cabinet toolbar, and phones keep each shelf on one row with its actions in a menu.
- A visitor who arrives while the hosted API is asleep sees **Waking Cubby up…** and continues to the Room without another click. The account check previously stopped after eight seconds.
- A Supabase token refresh keeps the open screen, unsaved fields, and cached data. It previously reopened the workspace and discarded drafts about once an hour.
- Entry editors close as soon as the API confirms a save. Trashing an entry opened from a link no longer shows an error, the Cubby Bot label no longer covers controls, and Search and Trash are fully styled when opened directly. A chosen theme persists across visits.
- The API reuses a confirmed token for up to 30 seconds and reads each list, search, and the analytics summary with one SQL statement. With simulated hosted latency, Dashboard data loads in 124 ms instead of 1,463 ms, and a shelf opens in 125 ms instead of 965 ms. Both API builds returned identical JSON for 1,092 requests.
- With equal API delays in throttled Chromium, cabinets appear in 1.6 seconds instead of 2.3 on a desktop connection and 4.9 seconds instead of 5.6 on slow 4G. The sign-in page takes about the same time as before.
- All 69 Vitest API tests passed on disposable PostgreSQL 17, and all 62 Playwright tests passed. The new browser tests fail against the previous version. An axe audit of ten screens in both themes at desktop and phone widths found no new issues. The small shelf labels in the cabinet artwork remain below the recommended target size, and the shelf list offers the same actions at full size.

## Next

1. Draft the Module 8 Release prep spec for migration and deployment checks, accessibility and responsive review, and the signed-in smoke tests. [Module roadmap](module-roadmap.md)

## Pending signed-in checks

1. Review the [Module 2 frontend](cabinets-and-shelves-spec.md) in the signed-in app, including a hosted photo upload.
2. Review the [Movies & Series workflow](entry-movies-spec.md) with a signed-in account against hosted Supabase.
3. Verify the [Physical Items workflow](entry-physical-items-spec.md) with a signed-in hosted account.
4. Verify [entry organization](entry-organization-spec.md) with a signed-in hosted account.
5. Save, open, trash, and restore a photo in the hosted Images flow. Verify real mobile camera capture on a supported device.
6. Open Cubby Bot and Smart Add from a signed-in hosted browser session. Verify draft review and manual save with sample content. [Cubby Bot spec](cubby-bot-spec.md) · [Deployment runbook](cubby-bot-deploy.md)
7. After release, verify Search in the signed-in hosted app, including changing filters and opening a result on a shelf. [Search spec](search-spec.md)
8. Verify Analytics with a signed-in Postman request and compare the hosted Dashboard with the collection before and after moving an entry to Trash and restoring it. [Analytics spec](analytics-spec.md)
9. Open the hosted app after the API has been idle and confirm that the wake-up screen continues to the Room. [UX and performance spec](ux-performance-spec.md)

## Carried forward

- AI Smart Add owns the remaining suggestion flow. Route timeouts and errors to manual entry, allow users to discard suggestions, and preserve corrections when a save needs to be retried. The diagrams.net visual review can happen alongside that module.

## Decision log

[Application stack](architecture/decisions/ADR-001-stack.md) · [Foundation frontend](architecture/decisions/ADR-002-foundation-frontend.md) · [Supabase Auth](architecture/decisions/ADR-003-supabase-auth.md) · [Private profile avatars](architecture/decisions/ADR-004-profile-avatars.md) · [Cabinet Trash](architecture/decisions/ADR-005-cabinet-trash.md) · [Cabinet decoration](architecture/decisions/ADR-006-cabinet-decoration.md) · [Bookmark entries](architecture/decisions/ADR-007-bookmark-entries.md)

[Movie posters](architecture/decisions/ADR-008-movie-posters.md) · [Entry organization](architecture/decisions/ADR-009-entry-organization.md) · [UX and performance](architecture/decisions/ADR-018-ux-performance.md)
