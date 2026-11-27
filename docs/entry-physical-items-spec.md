# Module 3 Physical Items

## Scope and acceptance criteria

- An owner can save a physical item in an active shelf with a title, quantity, condition, and optional description. Quantity is a positive whole number. Condition is required plain text up to 80 characters, so an owner can describe it in their own words.
- Reopening or refreshing the shelf shows the saved quantity and condition. An invalid edit identifies the field and preserves the last saved values.
- The owner can move the item to shared Trash, restore it to its original shelf, and confirm permanent deletion. Cabinet Trash preserves each item's individual Trash state. A shelf with an active or trashed item remains occupied.
- Another account cannot read or modify the item or use a foreign shelf to create it. Signed-out requests return `401`.

## Backend and frontend

- Use `type=physical_item` on the existing active and Trash list routes. The entry holds its title and description, and `PhysicalItemDetail` holds its quantity and condition. Add an enum migration and a one-to-one detail table. Verify valid and invalid inputs, ownership, and the Trash lifecycle on PostgreSQL.
- The selected shelf has an **Add item** form and cards that show the saved quantity and condition. Invalid form submissions keep the draft. **Trashed physical items** in shared Trash supports restore and confirmed permanent deletion.
