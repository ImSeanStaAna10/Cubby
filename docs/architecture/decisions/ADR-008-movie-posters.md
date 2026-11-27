# ADR-008 Movie poster URLs and metadata

## Decision

The Movies & Series entry stores an optional public HTTPS poster URL supplied by the owner or suggested from a source page. The browser renders the saved URL with a local fallback icon and sends no referrer. The entry stores URLs, and the lookup sends no image bytes to storage.

The API fetches metadata only when the owner requests it. It resolves source hostnames to public IPv4 addresses, connects to the checked address with HTTPS certificate validation for the original hostname, and checks redirects individually. The page request has a time limit, byte limit, and concurrency limit. The API extracts known image metadata and returns the suggested image URL for the owner to review.

If a page blocks access or provides an unusable preview, the owner can paste a poster URL or save the entry with the film icon.

[OWASP server-side request forgery prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
