import {
  Bookmark,
  ChevronDown,
  Film,
  Image as ImageIcon,
  Layers3,
  Package,
  Plus,
  SlidersHorizontal,
  StickyNote,
  X,
} from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { compactControlsMedia, useMediaQuery } from "../use-media-query";
import { EntryOrganizer } from "./EntryOrganization";
import { ShelfBookmarks } from "./ShelfBookmarks";
import { ShelfImages } from "./ShelfImages";
import { ShelfMovies } from "./ShelfMovies";
import { ShelfNotes } from "./ShelfNotes";
import { ShelfPhysicalItems } from "./ShelfPhysicalItems";
import { entryError } from "./entries-api";
import type { Entry, EntryFilters, EntryType } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";
import { useEntryLabels } from "./use-entries";
import "./shelf-entry-tools.css";

const entryTypes = [
  {
    type: "bookmark",
    title: "Link",
    tab: "Links",
    Icon: Bookmark,
    Section: ShelfBookmarks,
  },
  {
    type: "note",
    title: "Note",
    tab: "Notes",
    Icon: StickyNote,
    Section: ShelfNotes,
  },
  {
    type: "movie",
    title: "Movie or series",
    tab: "Watchlist",
    Icon: Film,
    Section: ShelfMovies,
  },
  {
    type: "physical_item",
    title: "Physical item",
    tab: "Items",
    Icon: Package,
    Section: ShelfPhysicalItems,
  },
  {
    type: "image",
    title: "Image",
    tab: "Images",
    Icon: ImageIcon,
    Section: ShelfImages,
  },
] as const;

const entryViews = [
  { type: "", tab: "All", Icon: Layers3 },
  ...entryTypes,
] as const;

export function ShelfEntries({
  cabinetId,
  shelfId,
  shelfLink,
  entry,
}: {
  cabinetId: string;
  shelfId: string;
  shelfLink?: ReactNode;
  entry?: Pick<Entry, "id" | "type">;
}) {
  const toolbarId = useId();
  const compact = useMediaQuery(compactControlsMedia);
  const [filters, setFilters] = useState<EntryFilters>({});
  const [type, setType] = useState<EntryType | "">(entry?.type ?? "");
  const [openTool, setOpenTool] = useState<"add" | "filters">();
  const [addType, setAddType] = useState<EntryType>();
  const [organizedEntry, setOrganizedEntry] = useState<Entry>();
  const [removedEntryId, setRemovedEntryId] = useState<string>();
  const labels = useEntryLabels(openTool === "filters" || !!organizedEntry);
  const [notice, setNotice] = useState("");
  const addTrigger = useRef<HTMLButtonElement>(null);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const focusAdd = useCallback(() => {
    addTrigger.current?.focus({ preventScroll: true });
  }, []);
  const activeLabels = [
    {
      key: "categoryId",
      kind: "category",
      label: labels.data?.categories.find(
        ({ id }) => id === filters.categoryId,
      ),
    },
    {
      key: "tagId",
      kind: "tag",
      label: labels.data?.tags.find(({ id }) => id === filters.tagId),
    },
  ] as const;
  const filterCount =
    Number(Boolean(filters.categoryId)) + Number(Boolean(filters.tagId));

  useLayoutEffect(() => {
    if (notice && results.current) {
      results.current.scrollTop = 0;
      status.current?.focus({ preventScroll: true });
    }
  }, [notice]);

  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [type, filters.categoryId, filters.tagId]);

  function startAdd(next: EntryType) {
    focusAdd();
    setOpenTool(undefined);
    setFilters({});
    setType(next);
    setAddType(next);
    setNotice("");
  }

  return (
    <ShelfEntryContext.Provider
      value={{
        filters,
        browseAll: type === "",
        linkedEntry:
          entry?.type === type && entry.id !== removedEntryId
            ? entry
            : undefined,
        addType,
        finishAdd: () => setAddType(undefined),
        focusAdd,
        organize: (entry) => {
          setNotice("");
          setOrganizedEntry(entry);
        },
        forgetEntry: setRemovedEntryId,
      }}
    >
      <div className="entry-shelf-layout">
        <div
          className="shelf-entry-tools"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !openTool) return;
            event.preventDefault();
            event.stopPropagation();
            const trigger = openTool === "add" ? addTrigger : filterTrigger;
            trigger.current?.focus();
            setOpenTool(undefined);
          }}
        >
          <button
            ref={addTrigger}
            type="button"
            className="cabinet-button cabinet-button-primary entry-add-trigger"
            aria-expanded={openTool === "add"}
            aria-controls={`${toolbarId}-add`}
            onClick={() => setOpenTool(openTool === "add" ? undefined : "add")}
          >
            <Plus size={17} aria-hidden="true" /> Add Anything
            <ChevronDown
              className="entry-disclosure-chevron"
              size={14}
              aria-hidden="true"
            />
          </button>
          <button
            ref={filterTrigger}
            type="button"
            className="cabinet-button entry-filter-trigger"
            aria-label="Filters"
            aria-expanded={openTool === "filters"}
            aria-controls={`${toolbarId}-filters`}
            aria-description={
              filterCount ? `Active label filters: ${filterCount}` : undefined
            }
            onClick={() =>
              setOpenTool(openTool === "filters" ? undefined : "filters")
            }
          >
            <SlidersHorizontal size={15} aria-hidden="true" /> Filters
            {filterCount > 0 && (
              <span className="entry-filter-count" aria-hidden="true">
                {filterCount}
              </span>
            )}
          </button>
          <div
            className="entry-add-options"
            id={`${toolbarId}-add`}
            hidden={openTool !== "add"}
          >
            {entryTypes.map(({ type, title, Icon }) => (
              <button
                key={type}
                type="button"
                data-entry-type={type}
                onClick={() => startAdd(type)}
              >
                <span className="entry-type-icon">
                  <Icon size={17} aria-hidden="true" />
                </span>
                {title}
              </button>
            ))}
          </div>
          <div
            className="entry-filter-fields"
            id={`${toolbarId}-filters`}
            hidden={openTool !== "filters"}
          >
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
            {filterCount > 0 && (
              <button
                type="button"
                className="cabinet-button"
                onClick={() => {
                  filterTrigger.current?.focus();
                  setFilters({});
                }}
              >
                Clear label filters
              </button>
            )}
          </div>
        </div>
        {compact ? (
          <label className="mobile-picker entry-view-picker">
            <span>Entry type</span>
            <select
              value={type}
              onChange={(event) =>
                setType(event.target.value as EntryType | "")
              }
            >
              {entryViews.map(({ type: view, tab }) => (
                <option key={view} value={view}>
                  {tab}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <fieldset className="entry-view-tabs">
            <legend className="sr-only">Entry type</legend>
            {entryViews.map(({ type: view, tab, Icon }) => (
              <label key={view} data-entry-type={view}>
                <input
                  type="radio"
                  className="sr-only"
                  name={toolbarId}
                  checked={type === view}
                  onChange={() => setType(view)}
                />
                <span>
                  <Icon size={15} aria-hidden="true" />
                  {tab}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {filterCount > 0 && (
          <ul
            className="entry-active-filters"
            aria-label="Active label filters"
          >
            {activeLabels.map(
              ({ key, kind, label }) =>
                filters[key] && (
                  <li key={key}>
                    <button
                      type="button"
                      aria-label={`Remove ${kind} filter${label ? ` ${label.name}` : ""}`}
                      onClick={() => {
                        filterTrigger.current?.focus();
                        setFilters({ ...filters, [key]: undefined });
                      }}
                    >
                      {label?.name ?? kind} <X size={13} aria-hidden="true" />
                    </button>
                  </li>
                ),
            )}
          </ul>
        )}
        <div
          ref={results}
          className="entry-shelf-results"
          data-view={type || "all"}
        >
          {shelfLink}
          {notice && (
            <p
              ref={status}
              role="status"
              tabIndex={-1}
              className="cabinet-notice"
            >
              {notice}
            </p>
          )}
          {entryTypes.map(
            ({ type: sectionType, Section }) =>
              (!type || type === sectionType || addType === sectionType) && (
                <Section key={sectionType} shelfId={shelfId} />
              ),
          )}
          {!type && (
            <div className="entry-shelf-loading">
              <p className="sr-only" role="status">
                Loading shelf…
              </p>
              <div className="row-placeholders" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
          {!type && (
            <div className="cabinet-empty bookmark-empty entry-shelf-empty">
              <Layers3 size={23} aria-hidden="true" />
              <strong>
                {filterCount
                  ? "No entries match these filters"
                  : "This shelf is empty"}
              </strong>
            </div>
          )}
          {organizedEntry && (
            <EntryOrganizer
              key={organizedEntry.id}
              entry={organizedEntry}
              cabinetId={cabinetId}
              labels={labels.data}
              onClose={() => setOrganizedEntry(undefined)}
              onComplete={(message, moved) => {
                if (moved) setRemovedEntryId(organizedEntry.id);
                setNotice(message);
                setOrganizedEntry(undefined);
              }}
            />
          )}
        </div>
      </div>
    </ShelfEntryContext.Provider>
  );
}
