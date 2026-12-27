# Workspace UX and performance

A cross-module polish slice before Module 8. It keeps the approved cottage art direction, API contract, and database schema.

## Problems measured before the change

- The hosted API sleeps when idle and took 18 seconds to answer its first request. The account check stopped after 8 seconds, so a returning visitor met an error screen and had to retry.
- Supabase refreshes the access token about once an hour. Each refresh replaced the whole workspace with the account check and discarded unsaved fields and cached data.
- Every API request checked its token with Supabase again (about 180 ms), and one Dashboard summary needed about ten database round trips (about 120 ms each).
- At 1440×900 the first cabinet sat below the fold. The Cubby Bot label covered page, entry, and sign-out controls.
- Opening Search or Trash directly left the avatar and entry labels unstyled.

## Acceptance criteria

### Waiting and sessions

- Opening Cubby while the API is asleep explains the wait within five seconds and continues to the requested screen without another click. An API that stays unavailable still leads to **Try again** and **Sign out**.
- The hosted site starts waking the API as soon as it loads, including on the sign-in page.
- When Supabase refreshes the token for the same account, the current screen, unsaved fields, and cached data stay. The next request uses the new token. Signing out or changing accounts clears the previous account's cached data.
- Lists show placeholders shaped like their content. A request that takes longer than five seconds shows a wake-up notice.

### Workspace

- At 1440×900 and 1366×768, the first row of cabinets is visible when the Room opens. On a 390×844 phone, **Your cabinets** is visible without scrolling.
- The Cubby Bot label appears on hover and keyboard focus. The mascot keeps its chat badge at every width.
- An entry editor closes and its shelf shows the change once the API confirms the save. Other affected lists refresh in the background.
- On phones each shelf uses one row with its actions in a menu. Reordering keeps the menu open.
- Search and Trash are fully styled when opened directly.
- Internal links use a chevron. The outward arrow is reserved for links that leave Cubby.
- Trashing an entry that was opened from a link or the cabinet artwork shows only the confirmation. Search focuses its text field on devices with a mouse or trackpad.
- The length of a shelf list does not stretch the cabinet page.

### Theme

- The chosen theme persists in the browser across visits. Until the user chooses, Cubby follows the device setting. The page paints in the right theme from its first frame.

### API

- A confirmed token is reused for up to 30 seconds and never past its expiry. Requests that arrive together share one check. Rejected tokens are checked again each time.
- The analytics summary reads from one SQL statement and therefore one snapshot.
- Entry lists read only the detail table for the requested type. Responses, status codes, and ownership rules stay the same.
- Database connections stay open between clicks within a limit of five per API process.

## Checks

- Vitest on disposable PostgreSQL covers token reuse, expiry, and rejection, the analytics snapshot, and every existing API case.
- Playwright covers the slow account check, a token refresh with an unsaved draft, direct visits to Search and Trash, theme persistence, the phone shelf menu, a save that finishes before its list refresh, and the visible first row.
- Compare simulated API latency and throttled page loads with the same scripts before and after.
