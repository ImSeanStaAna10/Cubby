import { Bookmark, Film, Image, Package, StickyNote } from "lucide-react";
import type { Entry } from "../entries/entries-api";
import {
  useBookmarkList,
  useImageList,
  useMovieList,
  useNoteList,
  usePhysicalItemList,
} from "../entries/use-entries";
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
  onOpen: (entry: Entry, trigger: HTMLButtonElement) => void;
}) {
  const target = { shelfId };
  const queries = [
    useBookmarkList(target),
    useNoteList(target),
    useMovieList(target),
    usePhysicalItemList(target),
    useImageList(target),
  ];
  const collections = queries.map<Entry[]>(
    (query) => query.data?.pages[0]?.items ?? [],
  );
  const objects = collections
    .flatMap((items) => items.slice(0, 1))
    .concat(collections.flatMap((items) => items.slice(1, 4)))
    .slice(0, 4);

  if (!objects.length) {
    return queries.every((query) => query.isSuccess) ? (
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
