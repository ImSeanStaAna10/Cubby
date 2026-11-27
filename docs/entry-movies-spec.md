# Module 3 Movies & Series

- A shelf can hold movies and series with a required title, one of three watch statuses (Plan to watch, Watching, Finished), and an optional description and movie-page link. Saved cards show the selected type and status after reload.
- A card accepts a manual HTTPS poster URL. **Find poster** looks for a preview image on the public HTTPS movie page and fills the poster field for review. The user can replace or clear it. The card shows a film icon when a poster is missing or fails to load. A failed lookup preserves the editor fields.
- Owner-scoped editing, Trash, restore to the original shelf, and confirmed permanent deletion follow the existing entry lifecycle.
- The API uses `type=movie` for both movies and series and stores the kind, status, source URL, and poster URL in `MovieDetail`. The existing entry routes handle CRUD and Trash. `POST /api/entries/movie-preview` accepts the movie-page URL and returns a poster suggestion. It sends bounded HTTPS requests to verified public addresses and extracts metadata without executing page scripts.
- Verify the API against PostgreSQL and exercise manual posters, automatic previews, fallback behavior, responsive cards, and Trash in the browser.
