# Browser bundle and cabinet preview performance

The browser uses Supabase Auth directly with the existing project-scoped storage key. PostgreSQL, Storage, and Realtime clients are unnecessary in the browser because Express supplies Cubby's data and media URLs. The workspace shell and password-recovery screens load on demand.

The cabinet artwork requests up to four entry summaries per visible shelf. The API queries the authenticated owner's active shelf, takes the newest representative from each available entry type first, and returns only the fields needed to render clickable objects. The browser keeps the summary in the same account- and session-scoped query cache as the full shelf and Trash lists. Entry writes invalidate the matching shelf preview.

The AI interface is available by default in local development. Hosted builds enable it through `VITE_SMART_ADD_ENABLED=true` after its provider and service are configured for the intended content.
