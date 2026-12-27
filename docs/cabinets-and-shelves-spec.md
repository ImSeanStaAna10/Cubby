# Module 2 Cabinets and Shelves

Approved. Depends on Supabase Auth, the `AppUser` migration, and PostgreSQL. [Module roadmap](module-roadmap.md)

## Scope and acceptance criteria

- The Cabinet room lists the signed-in user's active cabinets as furniture on a shared display shelf. Users can create, open, and decorate cabinets. **Customize** groups the design and photo controls. The name, color, icon, finish, and up to four stickers persist after reload. Old cabinets open with the painted finish and empty sticker slots.
- The cabinet opens and closes from its illustrated doors. Open compartments show up to four illustrated shortcuts to saved entries on each visible shelf. Selecting an object shows its entry type and focuses the matching inventory row. Cabinets with more than three shelves have previous and next compartment controls. These actions work with a keyboard and with reduced motion enabled.
- Selecting a visible shelf label highlights the shelf and shows its inventory beside the cabinet on desktop and in a bottom sheet on mobile. The shelf picker switches inventories without closing the panel. Closing the details returns keyboard focus to the initiating control when it remains visible. A shelf named with a complete HTTP(S) URL also shows a shortcut with a readable title, hostname, and the exact destination. The [bookmark slice](entry-bookmarks-spec.md) covers saved links with editable descriptions inside shelves.
- The desktop inventory index opens any shelf and offers name or hostname filtering when a cabinet has more than four shelves. The All view groups entries by type and lets users collapse populated groups. Counts show a plus sign when additional pages are available.
- In both the desktop drawer and mobile sheet, users can step through shelves in saved order or jump to any shelf with the picker. The controls show the current position and keep their focus when the shelf changes. The first and last shelves disable the corresponding arrow.
- Room and trashed cabinets request six records per page. Returning from a cabinet restores the selected Room page and display mode while those pages remain cached. Mobile shows one illustrated compartment at a time with a dropdown to jump to another shelf, and preserves the desktop multi-compartment layout on wider screens.
- An owner can frame a JPEG, PNG, or WebP photo up to 5 MiB, preview it before saving, and replace or remove it. An invalid upload preserves the saved photo. Restore keeps the design and photo. Permanent deletion removes the cabinet's saved photo.
- Users can create, rename, and reorder shelves. They can delete an empty shelf. Keyboard-accessible reorder controls save the order across reloads. On phones, each shelf row keeps these controls in a **Shelf options** menu that stays open while reordering. An invalid reorder leaves the saved order intact.
- **Move to Trash** hides a cabinet from Dashboard and blocks direct access through active cabinet and shelf routes. Trash shows the cabinet as one item and preserves its shelves, shelf order, and contents together.
- **Restore** returns the cabinet, its shelves, and their active contents to Dashboard. Moving a cabinet shows an **Undo** action on arrival in Trash that restores the cabinet with the same behavior. Entries already in Trash before the cabinet was moved stay in Trash.
- **Delete permanently** requires explicit confirmation in Trash. It removes the cabinet and its descendants. The cabinet disappears from Trash and cannot be restored. An active cabinet cannot be permanently deleted through the Trash endpoint. Trash retention is manual.
- Signed-out calls return `401`. Requests for another account's cabinet or shelf return `404`. Each account sees only its own active and trashed cabinets.

## API and data

- Add `Cabinet` with an `AppUser` owner and nullable `trashedAt`, and `Shelf` with a cabinet parent and saved position. Create the `AppUser` row on first cabinet creation when needed. Trash and restore change `trashedAt` while keeping the cabinet tree intact.
- Use `GET/POST /api/cabinets`, `GET/PATCH/DELETE /api/cabinets/:cabinetId`, `GET/POST /api/cabinets/:cabinetId/shelves`, and `PATCH/DELETE /api/shelves/:shelfId`. `PUT /api/cabinets/:cabinetId/shelves/order` commits the full order atomically.
- `DELETE /api/cabinets/:cabinetId` moves the cabinet to Trash. `GET /api/cabinets/trash` lists Trash. `POST /api/cabinets/trash/:cabinetId/restore` restores. `DELETE /api/cabinets/trash/:cabinetId` permanently deletes.
- Cabinet records save a finish, validated sticker placements, and an optional private photo path. `GET/PUT/DELETE /api/cabinets/:cabinetId/photo` manage the photo on an active cabinet. Supabase Storage holds the WebP object and only the owner gets a short-lived URL.

## Tasks and checks

- **Backend first.** Add the migration, validation, ownership and state checks, and OpenAPI contract. Guard restore and permanent deletion against concurrent requests. Run Vitest against PostgreSQL for CRUD, invalid ordering, Trash visibility, restore, permanent deletion, and cross-account denial. Verify the lifecycle in Postman with two accounts.
- **Frontend after backend review.** Build Dashboard cards, cabinet forms, shelf controls, and a Trash view reachable from Dashboard. Use Axios and TanStack Query. Check loading, empty, failure, and retry states. Use Playwright to verify the lifecycle after reload on desktop and mobile.
- **Later dependencies.** Module 3 adds individual items to the same Trash view. [Entry acceptance criteria](acceptance-criteria.md#entries) cover restore and permanent deletion. Module 4 adds uploads and Storage cleanup for entry attachments. Search and Analytics exclude trashed contents.
