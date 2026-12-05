import type { EntryType } from "../entries/entries-api";

export function cabinetEntryLink({
  cabinetId,
  shelfId,
  id,
  type,
}: {
  cabinetId: string;
  shelfId: string;
  id: string;
  type: EntryType;
}) {
  const query = new URLSearchParams({ shelf: shelfId, entry: id, type });
  return `/cabinets/${encodeURIComponent(cabinetId)}?${query}`;
}
