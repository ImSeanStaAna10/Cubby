import {
  Bookmark,
  ChevronDown,
  Film,
  Image,
  Package,
  StickyNote,
} from "lucide-react";
import { useContext, useState } from "react";
import type { ReactNode } from "react";
import type { EntryType } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";

const groupIcons = {
  bookmark: Bookmark,
  note: StickyNote,
  movie: Film,
  physical_item: Package,
  image: Image,
};

export function ShelfInventoryGroup({
  id,
  type,
  title,
  count,
  hasMore,
  empty,
  keepExpanded,
  children,
}: {
  id: string;
  type: EntryType;
  title: string;
  count?: number;
  hasMore: boolean;
  empty: boolean;
  keepExpanded: boolean;
  children: ReactNode;
}) {
  const context = useContext(ShelfEntryContext);
  const [collapsed, setCollapsed] = useState(false);
  const canCollapse = context?.browseAll && !!count && !keepExpanded;
  const isCollapsed = canCollapse && collapsed;
  const bodyId = `${id}-contents`;
  const countId = `${id}-count`;
  const Icon = groupIcons[type];
  const label = (
    <>
      <span className="entry-type-icon" aria-hidden="true">
        <Icon size={16} />
      </span>
      <span id={id}>{title}</span>
      {count !== undefined && (
        <span className="inventory-group-count" id={countId}>
          <span aria-hidden="true">
            {count}
            {hasMore ? "+" : ""}
          </span>
          <span className="sr-only">
            {hasMore ? `${count} or more entries` : `${count} entries`}
          </span>
        </span>
      )}
    </>
  );

  return (
    <section
      className="shelf-bookmarks"
      aria-labelledby={id}
      data-empty={empty}
      data-entry-type={type}
    >
      <h3 className="inventory-group-heading">
        {canCollapse ? (
          <button
            className="inventory-group-label"
            type="button"
            aria-labelledby={id}
            aria-describedby={countId}
            aria-expanded={!isCollapsed}
            aria-controls={bodyId}
            onClick={() => setCollapsed(!collapsed)}
          >
            {label}
            <ChevronDown
              className="inventory-group-caret"
              size={16}
              aria-hidden="true"
            />
          </button>
        ) : (
          <span className="inventory-group-label">{label}</span>
        )}
      </h3>
      <div className="inventory-group-body" id={bodyId} hidden={isCollapsed}>
        {children}
      </div>
    </section>
  );
}
