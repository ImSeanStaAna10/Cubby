import { Bookmark, Film, Image, Package, StickyNote } from "lucide-react";
import type { ShelfObject } from "../entries/entries-api";
import { useShelfObjects } from "../entries/use-entries";
import "./shelf-objects.css";

const objectIcons = {
  bookmark: Bookmark,
  note: StickyNote,
  movie: Film,
  physical_item: Package,
  image: Image,
};

export function ShelfObjects({
  shelfId,
  selectedEntryId,
  onOpen,
}: {
  shelfId: string;
  selectedEntryId?: string;
  onOpen: (entry: ShelfObject, trigger: HTMLButtonElement) => void;
}) {
  const query = useShelfObjects(shelfId);
  const objects = query.data ?? [];

  if (!objects.length) {
    return query.isSuccess ? (
      <span className="shelf-objects-empty" aria-hidden="true">
        Empty
      </span>
    ) : null;
  }

  return (
    <span className="shelf-objects">
      {objects.map((entry) => {
        const Icon = objectIcons[entry.type];
        return (
          <button
            className="shelf-object"
            key={entry.id}
            type="button"
            data-entry-type={entry.type}
            aria-label={`Find ${entry.title} on this shelf`}
            title={entry.title}
            aria-current={entry.id === selectedEntryId ? "true" : undefined}
            onClick={(event) => onOpen(entry, event.currentTarget)}
          >
            <span className="shelf-object-art" aria-hidden="true">
              <Icon strokeWidth={2.1} />
            </span>
          </button>
        );
      })}
    </span>
  );
}
