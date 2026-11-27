import { Ellipsis, Pencil, Tags, Trash2 } from "lucide-react";
import { useContext } from "react";
import type { Entry } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";

export function EntryCardActions({
  entry,
  onEdit,
  onTrash,
}: {
  entry: Entry;
  onEdit: () => void;
  onTrash: () => void;
}) {
  const context = useContext(ShelfEntryContext);
  return (
    <details
      className="entry-card-menu"
      name="shelf-entry-actions"
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
      onClick={(event) => {
        if (
          !(event.target instanceof Element) ||
          !event.target.closest("button")
        )
          return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary
        className="cabinet-icon-button"
        aria-label={`Actions for ${entry.title}`}
        title="Entry actions"
      >
        <Ellipsis size={20} aria-hidden="true" />
      </summary>
      <div className="entry-card-options">
        <button
          type="button"
          aria-label={`Edit ${entry.title}`}
          onClick={onEdit}
        >
          <Pencil size={16} aria-hidden="true" /> Edit details
        </button>
        <button
          type="button"
          aria-label={`Organize ${entry.title}`}
          onClick={() => context?.organize(entry)}
        >
          <Tags size={16} aria-hidden="true" /> Labels &amp; move
        </button>
        <button
          type="button"
          className="entry-card-trash"
          aria-label={`Move ${entry.title} to Trash`}
          onClick={onTrash}
        >
          <Trash2 size={16} aria-hidden="true" /> Move to Trash
        </button>
      </div>
    </details>
  );
}
