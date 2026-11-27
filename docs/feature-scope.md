# Feature Scope

## MVP — required

### Accounts and privacy
- Register, sign in, sign out, and retrieve the current account.
- Each user's cabinets, shelves, entries, and media remain private.
- Enforce ownership for reads, updates, and deletes.

### Personalized cabinets and shelves
- Create, view, and edit cabinets. Move them to Trash with their contents, restore them, or permanently delete them from Trash.
- Decorate cabinets with a name, color, icon, finish, stickers, and an optional framed photo.
- Create, rename, reorder, and delete shelves.
- Move an entry to another shelf.

### Entries
- Support image/screenshot, bookmark, movie/series, note, and physical-item entry types.
- Common fields: title, description, timestamps, category, tags, and shelf.
- Type-specific details: bookmark URL; movie watch status; physical-item condition and quantity.
- Create, view, and edit entries. Move individual entries to the same Trash view, restore them to their original shelf, or permanently delete them.

### Media
- Capture/select a picture on mobile; upload a file on desktop.
- Validate file type and size.
- Store media in Supabase Storage and media URL/metadata in PostgreSQL.

### AI Smart Add
- Analyze a selected image or screenshot on request.
- Suggest title, extracted text, category, tags, and short summary where supported.
- Let the user review and edit before saving.
- Allow manual entry if AI is unavailable or returns no useful result.

### Search and dashboard
- Search by title and description.
- Filter by cabinet, shelf, category, tag, and entry type.
- Dashboard counts for cabinets, shelves, entries, and entry types.
- Recently added entries and basic category/type charts.

### UI
- Responsive desktop/mobile layout with light and dark themes.
- Loading, empty, validation, success, and error states.
- Accessible contrast, keyboard access, and labels for icon-only controls.

## Later enhancements
- AI summary/tagging for bookmarked pages.
- Natural-language or semantic search.
- Cabinet sharing and collaboration.
- Wishlist and lending tracker.
- More file types, exports, and backups.
- Advanced drag-and-drop shelf layouts.

## Initial non-goals
- Public social feed or marketplace.
- Video hosting.
- Automatic saving of AI output without user review.
- Complex roles or organization-wide administration.
