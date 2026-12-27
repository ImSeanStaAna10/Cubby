import {
  Bookmark,
  ChevronDown,
  Film,
  Image,
  Package,
  StickyNote,
} from "lucide-react";
import { useContext, useLayoutEffect, useRef, useState } from "react";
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
  pending,
  empty,
  keepExpanded,
  linkedState,
  children,
}: {
  id: string;
  type: EntryType;
  title: string;
  count?: number;
  hasMore: boolean;
  pending: boolean;
  empty: boolean;
  keepExpanded: boolean;
  linkedState?: { kind: "loading" } | { kind: "error"; retry: () => void };
  children: ReactNode;
}) {
  const context = useContext(ShelfEntryContext);
  const section = useRef<HTMLElement>(null);
  const focusedEntry = useRef<string>(undefined);
  const linkedId = context?.linkedEntry?.id;
  useLayoutEffect(() => {
    if (!linkedId || focusedEntry.current === linkedId) return;
    const frame = requestAnimationFrame(() => {
      const row = section.current?.querySelector<HTMLElement>(
        `[data-entry-id="${CSS.escape(linkedId)}"]`,
      );
      if (row) {
        focusedEntry.current = linkedId;
        row.focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [linkedId, count]);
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
      ref={section}
      className="shelf-bookmarks"
      aria-labelledby={id}
      data-pending={pending || undefined}
      data-empty={empty}
      data-entry-type={type}
    >
      {linkedState?.kind === "loading" && <p role="status">Opening entry…</p>}
      {linkedState?.kind === "error" && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            Could not open the selected entry.
          </p>
          <button
            className="cabinet-button"
            type="button"
            onClick={linkedState.retry}
          >
            Retry opening entry
          </button>
        </div>
      )}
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
