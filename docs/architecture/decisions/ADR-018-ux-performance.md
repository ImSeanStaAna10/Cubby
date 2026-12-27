# ADR-018 Session continuity and faster reads

## Status

Accepted 2026-12-27. Scope and checks are in the [UX and performance spec](../../ux-performance-spec.md).

## Context

The hosted API, database, and Supabase Auth are separate network hops. A plain API response took about 60 ms from a browser, one database round trip added about 120 ms, and one Supabase token check added about 180 ms. The free API also sleeps when idle and took 18 seconds to answer its first request.

## Decisions

- **Token checks.** Express still asks Supabase to verify each access token. Requests that arrive together share one check, and a confirmed account is reused for up to 30 seconds, never past the token's expiry. Rejections and outages are never reused. The trade-off is that Express can accept a signed-out or disabled session's token for up to 30 seconds. The browser discards its token at sign-out, and Supabase access tokens already stay valid for its other services until they expire.
- **Sessions in the browser.** A refreshed token continues the same sign-in. The open screen, unsaved fields, and cached data stay, and later requests use the new token. A new sign-in or another account still gets separate cache keys, and the previous account's data is removed. Reads that failed around the refresh run again.
- **Fewer database round trips.** The analytics summary, entry lists, Trash lists, and search each use one SQL statement that joins details and labels. A single statement also gives the summary one snapshot, which replaces the repeatable-read transaction. Lists confirm access with a second query only when they are empty.
- **Warm connections.** Each API process keeps up to five database connections open for five minutes. The Supabase project's pool size, often 15, limits all session-mode clients, so this leaves room for a release overlap and local development. The previous limit was ten. [Session-mode limits](https://github.com/orgs/supabase/discussions/22305)
- **Waiting.** API requests allow 75 seconds so a sleeping service can answer. The account screen explains the wait, and the workspace shows a notice after five seconds. The hosted site calls `/api/health` as it loads, which starts the API while a visitor signs in.
- **Loading in parallel.** A returning visitor's browser fetches the account check, workspace shell, and requested screen together. The Room's data loads during the account check. Express authorizes each request itself, and private screens still render only after the check passes. Other screens load while the browser is idle.

## Verification

The same script measured both API builds with 100 ms of simulated database latency and 200 ms for each token check.

| Flow | Before | After |
| --- | ---: | ---: |
| Load the Dashboard | 1,463 ms | 124 ms |
| Open a shelf | 965 ms | 125 ms |
| Search | 587 ms | 137 ms |
| Open Trash | 840 ms | 249 ms |
| Open a cabinet | 467 ms | 249 ms |

Both builds returned identical JSON for 1,092 requests over the same data, covering filters, paging, search punctuation, Trash, and a second account. Each statement ran in under 10 ms on a 32,500-entry PostgreSQL 17 fixture and read entries through the existing indexes.
