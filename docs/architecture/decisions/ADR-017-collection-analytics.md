# ADR-017 Collection analytics

The Dashboard reads its totals, type and category counts, and five recent entries from one authenticated endpoint. All queries scope the collection through the caller's active cabinets. One SQL statement reads the counts and recent list from a single snapshot, so they stay consistent when someone saves or trashes an entry during a request. A PostgreSQL integration test reads summaries while cabinets, shelves, and entries are being saved together and checks that the totals always agree. [Performance decision](ADR-018-ux-performance.md)

The service aggregates the existing saved entries and includes empty shelves in the shelf total. Across all five types, each entry contributes once to the total. Recent entries reuse the cabinet and shelf identifiers needed by the existing entry links.

On a local PostgreSQL 17 fixture with 32,500 entries across 101 accounts, the summary for an account with 2,500 entries used existing shelf, entry, and category indexes. The original seven SELECT statements took about 12 ms of combined PostgreSQL execution time, and the single statement that replaced them took about 9 ms. The service reuses the current schema and indexes.

The Dashboard keeps the summary in the existing in-memory browsing cache under the current account and session. Entry organization and Trash reuse the existing collection-wide invalidation, while cabinet, shelf, and individual entry edits also invalidate the summary when they can affect counts or recent entries. The API marks authenticated responses `no-store`.

The cottage and overview use native links to move between the illustrated scene, cabinet gallery, and collection search. Type and category links use URL parameters so they work in a new tab or after reload. The API still validates those filters and applies ownership. Uncategorized remains a count in the overview. The cottage uses responsive WebP variants produced with the built-in image generator and resized for the Room.

**Cottage illustration prompt**

> Use case: illustration-story. A single original cozy illustrated cottage for the front scene of Cubby, a playful personal cabinet app. Wide landscape 3:2 illustration, an entire inviting small timber cottage centered with roof, low chimney, an arched teal wooden front door, two amber-paned windows, terracotta roof tiles, two stone steps and modest flower pots, nestled at the edge of a little farm. The whole cottage fits inside the center 72 percent of the image with a strip of grass and stepping stones in the foreground and softly painted landscape at the sides. Front view with slight isometric depth, house shape strongly readable at a tiny mobile size. Hand-painted textured gouache, sketchbook ink outlines, restrained warm cream, baked clay and sage with earthy shadow colors, muted late-afternoon sky. Make it feel like the title scene of a handcrafted cozy game. The app will overlay its own characters and controls. No people, no animals, no interface, no letters, no watermark.

[Analytics spec](../../analytics-spec.md) · [API and Postman guide](../../api-overview.md#collection-analytics)

The night edition preserves the layout of the day scene so the door retains its hit area in both themes. The React theme setting selects the corresponding desktop and mobile WebP sources before render. The browser chooses the image size and requests the other scene only when the user switches themes.

**Night cottage illustration prompt**

> Use case: lighting-weather. Create the matched nighttime version of the supplied Cubby cottage illustration. Keep the exact framing, front-facing cottage silhouette, roof lines, chimney, arched teal door, windows, front porch steps, pots, path, and the position of all landmarks. Same hand-painted gouache and ink texture. Relight it as a clear starry farm night with a deep indigo sky, tiny hand-painted stars, a cool muted lavender-blue horizon, and gentle blue moonlight on the walls, grass and terracotta. Let the existing amber windows and porch lantern cast warm pools of light around the entrance. Preserve enough contrast to read the full house clearly at mobile size. The front-door control in the app must line up at the same spot in both scenes. Keep the same 3:2 composition. No text, UI, people, animals, or new foreground objects.
