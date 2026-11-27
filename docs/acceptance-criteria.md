# MVP acceptance criteria

Status — Draft for review. The criteria below cover the documented MVP. The decisions at the end need confirmation before the affected criteria can be finalized.

Sources — [Feature scope](feature-scope.md), [product brief](product-brief.md), [module roadmap](module-roadmap.md), [draft ERD](database/erd.md), and [design system](design-system.md).

## Foundation and shared UI

- At desktop and mobile widths, a user can reach the main workflows through the desktop sidebar and mobile bottom navigation, respectively. Content and controls remain usable in both light and dark themes.
- A keyboard user can reach and operate the controls needed for the main workflows and see which control has focus. Icon-only controls have accessible names. Text and controls meet the contrast target for both themes, and status is conveyed in text or with another cue besides color.
- When a relevant request is pending, returns an empty result, fails validation, succeeds, or fails, the screen shows a state that explains the outcome. After a recoverable failure, the user can correct the input or retry from the same flow.
- Release verification repeats the core flows on desktop and mobile in both themes and exercises keyboard access, contrast, and private-resource access.

## Authentication and privacy

- A visitor can register with valid account details, sign in, and retrieve their own account. Invalid registration or sign-in details produce an error and leave the visitor signed out.
- A visitor can sign in with Google and reach Dashboard after account verification. Cancelling Google authorization returns the visitor to a retry path without a session.
- A visitor can request a password reset email, open the link in the same browser, and save a new password. The next sign-in accepts the new password and rejects the old one. Expired or invalid links lead to a new reset request.
- A signed-in user can change their password in Settings with the correct current password and matching confirmation. Invalid current credentials or a mismatched confirmation leave the password unchanged.
- After sign-out, reopening a protected screen or requesting the current account from that session requires signing in again.
- With two test accounts, each account can list, open, and modify only its own cabinets, shelves, entries, and media. Direct requests using another account's IDs or media references are denied. Search and analytics return data for the signed-in account only.

## Cabinets and shelves

- A signed-in user can create, list, open, edit, and delete a cabinet. Its saved name, color, icon, finish, and sticker placements appear after reload. An owner can preview, save, replace, or remove an optional private framed photo. A rejected upload leaves the saved photo intact.
- A user can create, rename, reorder, and delete empty shelves within a cabinet. Names and order persist after reload. A shelf with active or trashed entries is still occupied.
- Moving a cabinet to Trash hides it from Dashboard and preserves its shelves and entries. Restoring it brings back the cabinet and its previously active contents. Confirming permanent deletion removes the cabinet and all its contents from Trash.
- The cabinet dashboard lists the signed-in user's cabinets and provides access to cabinet and shelf views.

## Entries

- From **Add Anything**, a user can create, list, and reopen each supported entry type — image or screenshot, bookmark, movie or series, note, and physical item.
- On reopening an entry, the user can see its saved title, description, category, tags, shelf, and timestamps as applicable. A bookmark retains its URL, a movie or series retains its watch status, and a physical item retains its condition and quantity.
- An edit persists after reload. A rejected edit shows which input needs correction and leaves the stored entry intact.
- Moving an individual entry to Trash hides it from its shelf, search results, and recent entries. Its owner can restore it to the original shelf with its details intact or confirm permanent deletion from the same Trash view used for cabinets.
- While the parent cabinet is in Trash, the cabinet represents its contents as one group. Restoring the cabinet makes individually trashed entries available in Trash again. Permanently deleting the cabinet removes those entries too.
- A user can move an entry to another eligible shelf. After reload, the destination shows the entry once and the source shelf omits it. Moving an entry to another account's shelf is denied.

## Images

- On a supported mobile device a user can take a picture or select one from the device, and on desktop they can choose a local file. A valid image shows a preview before save. After saving and reopening the entry, the owner can view the image.
- An unsupported type or a file above the configured size limit is rejected with a reason. The flow returns the user to image selection so they can choose a replacement.
- A successful upload stores the file in Supabase Storage and its URL and metadata in PostgreSQL. An authorized request resolves the saved image reference, and an unauthorized request is denied.

## AI Smart Add

- With an image or screenshot selected, the user can explicitly request analysis. When returned, suggested title, extracted text, category, tags, and short summary appear for review before save.
- The user can edit or discard suggestions and explicitly save the entry. The saved entry reflects the values the user chose to keep. Running analysis alone creates zero cabinet records.
- Skipping analysis, a timeout, a service error, or a response with no usable suggestions still allows the user to complete a manual save.

## Search

- A test collection includes a title-only match, a description-only match, and a nonmatching entry. A search returns both matches and excludes the nonmatching entry.
- Cabinet, shelf, category, tag, and entry type each narrow the results. A query with a filter returns entries that satisfy both. A query with no matches shows an empty state and leaves the controls available.
- For a fixed result set that spans multiple pages, paging through the results returns every matching entry once. Filters continue to apply as the user pages through results.

## Analytics and dashboard

- For a known collection, the dashboard shows the correct cabinet, shelf, and entry totals and counts by entry type. The charts by type and category match the saved entries.
- Recent entries are ordered by creation time, newest first. Adding or deleting an entry updates the applicable counts, charts, and recent entries when the dashboard is revisited. A new account shows zero totals and clear empty states.

## Remaining decisions and document alignment

| Decision | What needs confirmation |
| --- | --- |
| Entry placement and moves | The product journey asks for a cabinet and shelf, and the ERD and Mermaid diagram model one shelf per entry. The ERD also asks whether direct-to-cabinet or multi-shelf placement is allowed. Confirm exactly one shelf per entry and whether moves between cabinets owned by the same user are allowed. |
| Media cleanup | Trashed cabinets and entries retain their media for restore. Permanent deletion removes the associated media. The Images spec needs to define cleanup and retry behavior for permanent deletion and cover replacement. |
| Entry fields and classification | Confirm required fields and allowed values per entry type, including watch status, condition, and quantity. The ERD diagram shows a category for each entry and the written ERD leaves category ownership open. Confirm whether uncategorized entries are allowed, who can create categories, and whether users can create tags during entry editing. |
| Entry image limits | Confirm supported formats, the maximum size, and the number of images allowed per entry. The cabinet photo limits are in the Module 2 spec. |
| Accepted AI suggestions | The scope includes extracted text and a summary, and the ERD has no dedicated fields for either. Decide whether accepted values go in the description, are stored separately, or appear only during review. Confirm whether suggestions can be accepted individually. |
| Search and recent entries | Confirm case and partial-match rules, how multiple filters combine, and the recent-entry limit. The roadmap includes pagination and sorting, while the scope leaves those details open. Confirm page size, default order, and any user-facing sort options. |
| Account settings and accessibility | The use cases and design screen map mention profile settings, while the feature scope explicitly requires current-account retrieval. Confirm whether launch includes profile editing and whether theme preference persists across sessions. Record the target for contrast verification in the UI spec. |

The roadmap places cabinet views before the analytics slice and lists filter work under both Entries and Search. The criteria follow that order by placing the cabinet list with Cabinets and shelves and full search and filter verification with Search. Foundation and Release prep also include technical tasks whose acceptance checks belong in their module specs.
