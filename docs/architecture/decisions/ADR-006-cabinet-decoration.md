# ADR-006 Cabinet decoration

## Decision

- Save the cabinet finish and up to four validated sticker placements on the cabinet. Existing cabinets use the painted finish with no stickers. One illustrated cabinet component renders the Dashboard card, cabinet view, and editing preview.
- A photo belongs to an existing cabinet and saves separately from its design. The API validates JPEG, PNG, and WebP inputs up to 5 MiB, normalizes them to WebP, and stores the object in the private `cabinet-photos` bucket. The database stores the object path. Owner-scoped photo reads issue a five-minute signed URL. [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- Trash preserves the saved design and photo. Permanent deletion removes the cabinet record before cleaning up its private Storage object. If cleanup fails, the API logs the unused path for follow-up. Replacement and removal use the same cleanup approach.
- The illustrated doors open from a keyboard-accessible control. CSS transforms and lighting transitions follow the device's reduced-motion setting. The interior illustration previews up to three named shelves, and the shelf controls expose the complete list.
- The frontend loads workspace pages on demand. Cabinet and shelf reads stay fresh in memory for 30 seconds and unused queries expire after two minutes. Shelf reads wait for the cabinet to open. Query keys include the account and session revision, and a session change discards the previous cabinet cache.
