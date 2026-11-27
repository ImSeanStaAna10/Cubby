import { useLayoutEffect, useRef, useState } from "react";
import { EntryOrganizer } from "./EntryOrganization";
import { ShelfBookmarks } from "./ShelfBookmarks";
import { ShelfMovies } from "./ShelfMovies";
import { ShelfNotes } from "./ShelfNotes";
import { ShelfPhysicalItems } from "./ShelfPhysicalItems";
import { entryError } from "./entries-api";
import type { Entry, EntryFilters, EntryType } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";
import { useEntryLabels } from "./use-entries";
import "./shelf-entry-tools.css";

const entryTypes = [
  { type: "bookmark", title: "Link", Section: ShelfBookmarks },
  { type: "note", title: "Note", Section: ShelfNotes },
  { type: "movie", title: "Movie or series", Section: ShelfMovies },
  {
    type: "physical_item",
    title: "Physical item",
    Section: ShelfPhysicalItems,
  },
] as const;

export function ShelfEntries({
  cabinetId,
  shelfId,
}: {
  cabinetId: string;
  shelfId: string;
}) {
  const labels = useEntryLabels();
  const [filters, setFilters] = useState<EntryFilters>({});
  const [type, setType] = useState("");
  const [addType, setAddType] = useState<EntryType>();
  const [organizedEntry, setOrganizedEntry] = useState<Entry>();
  const [notice, setNotice] = useState("");
  const addMenu = useRef<HTMLDetailsElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (notice) status.current?.focus({ preventScroll: true });
  }, [notice]);

  function startAdd(next: EntryType) {
    addMenu.current?.querySelector("summary")?.focus();
    if (addMenu.current) addMenu.current.open = false;
    setFilters({});
    if (type) setType(next);
    setAddType(next);
    setNotice("");
  }

  return (
    <ShelfEntryContext.Provider
      value={{
        filters,
        addType,
        finishAdd: () => setAddType(undefined),
        organize: (entry) => {
          setNotice("");
          setOrganizedEntry(entry);
        },
      }}
    >
      <div className="shelf-entry-tools">
        <details ref={addMenu} className="entry-add-menu">
          <summary className="cabinet-button cabinet-button-primary">
            Add Anything
          </summary>
          <div className="entry-add-options">
            {entryTypes.map(({ type, title }) => (
              <button
                key={type}
                type="button"
                className="cabinet-button"
                onClick={() => startAdd(type)}
              >
                {title}
              </button>
            ))}
          </div>
        </details>
        <details className="entry-filter-menu">
          <summary className="cabinet-button">Filters</summary>
          <div className="entry-filter-fields">
            <label className="cabinet-field">
              Entry type
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="">All types</option>
                {entryTypes.map(({ type, title }) => (
                  <option key={type} value={type}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label className="cabinet-field">
              Category filter
              <select
                value={filters.categoryId ?? ""}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    categoryId: event.target.value || undefined,
                  })
                }
              >
                <option value="">All categories</option>
                {labels.data?.categories.map(({ id, name }) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="cabinet-field">
              Tag filter
              <select
                value={filters.tagId ?? ""}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    tagId: event.target.value || undefined,
                  })
                }
              >
                <option value="">All tags</option>
                {labels.data?.tags.map(({ id, name }) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {labels.isPending && <p role="status">Loading labels…</p>}
            {labels.isError && (
              <div>
                <p className="cabinet-error" role="alert">
                  {entryError(labels.error, "Could not load labels.").message}
                </p>
                <button
                  type="button"
                  className="cabinet-button"
                  onClick={() => void labels.refetch()}
                >
                  Retry labels
                </button>
              </div>
            )}
            {(type || filters.categoryId || filters.tagId) && (
              <button
                type="button"
                className="cabinet-button"
                onClick={(event) => {
                  event.currentTarget
                    .closest("details")
                    ?.querySelector("summary")
                    ?.focus();
                  setType("");
                  setFilters({});
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </details>
      </div>
      {notice && (
        <p ref={status} role="status" tabIndex={-1} className="cabinet-notice">
          {notice}
        </p>
      )}
      {entryTypes.map(
        ({ type: sectionType, Section }) =>
          (!type || type === sectionType || addType === sectionType) && (
            <Section key={sectionType} shelfId={shelfId} />
          ),
      )}
      {organizedEntry && (
        <EntryOrganizer
          key={organizedEntry.id}
          entry={organizedEntry}
          cabinetId={cabinetId}
          labels={labels.data}
          onClose={() => setOrganizedEntry(undefined)}
          onComplete={(message) => {
            setNotice(message);
            setOrganizedEntry(undefined);
          }}
        />
      )}
    </ShelfEntryContext.Provider>
  );
}
