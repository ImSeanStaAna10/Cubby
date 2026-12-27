import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import cubby from "../assets/cubby-logo.png";
import type { VerifiedAccount } from "../auth/account-api";
import { cabinetEntryLink } from "../cabinets/cabinet-entry-link";
import { readShelfLink } from "../cabinets/shelf-link";
import {
  useCabinetAccess,
  useCabinetList,
  useCabinetShelves,
} from "../cabinets/use-cabinets";
import { ScenicHeader } from "../components/ScenicHeader";
import { entryError } from "../entries/entries-api";
import type { EntrySearch, EntryType } from "../entries/entries-api";
import { entryTypes } from "../entries/entry-type-info";
import { useEntryLabels, useEntrySearch } from "../entries/use-entries";
import { useMediaQuery } from "../use-media-query";
import { collectionSearchLink, readCollectionSearchLink } from "./search-link";
import "./search.css";

type SearchState = {
  filters: EntrySearch;
  offsets: number[];
  accountId: string;
};
function SearchFilters({
  filters,
  count,
  onChange,
}: {
  filters: EntrySearch;
  count: number;
  onChange: (filters: EntrySearch) => void;
}) {
  const cabinetQuery = useCabinetList("active");
  const cabinets = cabinetQuery.data?.pages.flatMap(({ items }) => items) ?? [];
  const cabinet = useCabinetAccess();
  const shelves = useCabinetShelves(
    cabinet,
    filters.cabinetId ?? "",
    Boolean(filters.cabinetId),
  );
  const labels = useEntryLabels(true);
  return (
    <div className="search-filter-fields">
      <label>
        Cabinet
        <select
          value={filters.cabinetId ?? ""}
          onChange={(event) =>
            onChange({
              ...filters,
              cabinetId: event.target.value || undefined,
              shelfId: undefined,
            })
          }
        >
          <option value="">
            {cabinetQuery.isPending ? "Loading cabinets…" : "All cabinets"}
          </option>
          {filters.cabinetId &&
            !cabinets.some(({ id }) => id === filters.cabinetId) && (
              <option value={filters.cabinetId}>Selected cabinet</option>
            )}
          {cabinets.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {cabinetQuery.isError && !cabinetQuery.isFetchNextPageError && (
        <button
          className="search-inline-action"
          type="button"
          onClick={() => void cabinetQuery.refetch()}
        >
          Retry loading cabinets
        </button>
      )}
      {cabinetQuery.hasNextPage && (
        <button
          className="search-inline-action"
          type="button"
          disabled={cabinetQuery.isFetchingNextPage}
          onClick={() => void cabinetQuery.fetchNextPage()}
        >
          {cabinetQuery.isFetchingNextPage
            ? "Loading cabinets…"
            : cabinetQuery.isFetchNextPageError
              ? "Retry loading more cabinets"
              : "Load more cabinets"}
        </button>
      )}
      <label>
        Shelf
        <select
          disabled={!filters.cabinetId || shelves.isPending}
          value={filters.shelfId ?? ""}
          onChange={(event) =>
            onChange({ ...filters, shelfId: event.target.value || undefined })
          }
        >
          <option value="">
            {!filters.cabinetId
              ? "Choose a cabinet first"
              : shelves.isPending
                ? "Loading shelves…"
                : "All shelves"}
          </option>
          {filters.shelfId &&
            !shelves.data?.some(({ id }) => id === filters.shelfId) && (
              <option value={filters.shelfId}>Selected shelf</option>
            )}
          {shelves.data?.map(({ id, name }) => (
            <option key={id} value={id}>
              {readShelfLink(name)?.title ?? name}
            </option>
          ))}
        </select>
      </label>
      {shelves.isError && (
        <button
          className="search-inline-action"
          type="button"
          onClick={() => void shelves.refetch()}
        >
          Retry loading shelves
        </button>
      )}
      <label>
        Entry type
        <select
          value={filters.type ?? ""}
          onChange={(event) =>
            onChange({
              ...filters,
              type: (event.target.value || undefined) as EntryType | undefined,
            })
          }
        >
          <option value="">All types</option>
          {Object.entries(entryTypes).map(([type, { label }]) => (
            <option key={type} value={type}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ["categoryId", "Category", "All categories", labels.data?.categories],
          ["tagId", "Tag", "All tags", labels.data?.tags],
        ] as const
      ).map(([key, label, untargeted, options]) => (
        <label key={key}>
          {label}
          <select
            value={filters[key] ?? ""}
            onChange={(event) =>
              onChange({ ...filters, [key]: event.target.value || undefined })
            }
          >
            <option value="">
              {labels.isPending ? "Loading labels…" : untargeted}
            </option>
            {filters[key] &&
              !options?.some(({ id }) => id === filters[key]) && (
                <option value={filters[key]}>
                  Selected {label.toLowerCase()}
                </option>
              )}
            {options?.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ))}
      {labels.isError && (
        <button
          className="search-inline-action"
          type="button"
          onClick={() => void labels.refetch()}
        >
          Retry loading labels
        </button>
      )}
      {count > 0 && (
        <button
          className="search-inline-action"
          type="button"
          onClick={() => onChange({ q: filters.q, sort: filters.sort })}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}

export function SearchPage() {
  const { id: accountId } = useOutletContext<VerifiedAccount>();
  const navigate = useNavigate();
  const location = useLocation();
  const saved = location.state as SearchState | null;
  const { filters, offsets } =
    saved?.accountId === accountId
      ? saved
      : { filters: readCollectionSearchLink(location.search), offsets: [0] };
  const [draft, setDraft] = useState(filters.q ?? "");
  const [validation, setValidation] = useState("");
  const [expanded, setExpanded] = useState(false);
  const compact = useMediaQuery("(width < 54rem)");
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const startsBlank = !saved && !location.search;
  useEffect(() => {
    // Typing comes first here, without opening a touch keyboard unasked.
    if (startsBlank && window.matchMedia("(pointer: fine)").matches)
      input.current?.focus({ preventScroll: true });
  }, [startsBlank]);
  const offset = offsets.at(-1) ?? 0;
  const search = useEntrySearch(filters, offset);
  const labels = useEntryLabels(Boolean(filters.categoryId));
  const selectedCategory = labels.data?.categories.find(
    ({ id }) => id === filters.categoryId,
  );
  const results = search.data?.items ?? [];
  const nextOffset = search.data?.nextOffset ?? null;
  const filterCount = [
    filters.cabinetId,
    filters.shelfId,
    filters.type,
    filters.categoryId,
    filters.tagId,
  ].filter(Boolean).length;
  const filtered = Boolean(filters.q || filterCount);

  function update(next: EntrySearch, pages = [0]) {
    void navigate(collectionSearchLink(next), {
      replace: true,
      state: { filters: next, offsets: pages, accountId } satisfies SearchState,
    });
  }

  function changePage(pages: number[]) {
    update(filters, pages);
    heading.current?.focus();
  }

  return (
    <div className="collection-search">
      <ScenicHeader className="search-desk">
        <div className="search-desk-copy">
          <h1>Search your collection</h1>
          <p>Find saved things across all your cabinets.</p>
        </div>
        <img
          className="search-desk-cubby"
          src={cubby}
          alt=""
          width={110}
          height={110}
          decoding="async"
        />
        <form
          role="search"
          aria-label="Collection search"
          className="search-form"
          onSubmit={(event) => {
            event.preventDefault();
            const q = draft.trim();
            if ([...q].length > 160) {
              setValidation("Enter up to 160 search characters.");
              return;
            }
            setValidation("");
            if (q === (filters.q ?? "") && offset === 0) void search.refetch();
            else update({ ...filters, q: q || undefined });
          }}
        >
          <label className="search-input">
            <Search size={21} aria-hidden="true" />
            <span className="sr-only">Search by title or description</span>
            <input
              ref={input}
              type="search"
              placeholder="Enter a keyword"
              value={draft}
              aria-invalid={Boolean(validation)}
              aria-describedby={validation ? "search-validation" : undefined}
              onChange={(event) => {
                setDraft(event.target.value);
                setValidation("");
              }}
            />
          </label>
          <button className="auth-primary" type="submit">
            Search
          </button>
          {validation && (
            <p
              className="search-validation"
              id="search-validation"
              role="alert"
            >
              {validation}
            </p>
          )}
        </form>
      </ScenicHeader>

      <div className="search-layout">
        <aside
          className="search-filter-panel"
          aria-labelledby={compact ? undefined : "search-filters-heading"}
        >
          {compact ? (
            <button
              className="search-filter-heading"
              type="button"
              aria-expanded={expanded}
              aria-controls="search-filter-content"
              onClick={() => setExpanded(!expanded)}
            >
              <SlidersHorizontal size={19} aria-hidden="true" />
              <span>Filters{filterCount > 0 && ` (${filterCount})`}</span>
              <ChevronDown
                className="search-filter-caret"
                size={18}
                aria-hidden="true"
              />
            </button>
          ) : (
            <h2 className="search-filter-heading" id="search-filters-heading">
              <SlidersHorizontal size={19} aria-hidden="true" /> Filters
            </h2>
          )}
          <div id="search-filter-content" hidden={compact && !expanded}>
            {(!compact || expanded) && (
              <SearchFilters
                filters={filters}
                count={filterCount}
                onChange={(next) => update(next)}
              />
            )}
          </div>
        </aside>

        <section
          className="search-results"
          aria-labelledby="search-results-heading"
        >
          <header className="search-results-header">
            <div>
              <h2 id="search-results-heading" ref={heading} tabIndex={-1}>
                {filtered ? "Search results" : "Saved entries"}
              </h2>
              <p role="status" aria-atomic="true">
                {search.isPending || search.isFetching
                  ? "Searching…"
                  : results.length > 0 && !search.isError
                    ? `Showing ${offset + 1}–${offset + results.length}`
                    : ""}
              </p>
            </div>
            <label className="search-sort">
              Sort by
              <select
                value={filters.sort}
                onChange={(event) =>
                  update({
                    ...filters,
                    sort: event.target.value === "oldest" ? "oldest" : "newest",
                  })
                }
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>
            </label>
          </header>
          {(filters.type || filters.categoryId) && (
            <div
              className="search-active-labels"
              aria-label="Active type and category filters"
            >
              {filters.type && (
                <button
                  type="button"
                  onClick={() => update({ ...filters, type: undefined })}
                >
                  <span className="sr-only">Remove type filter: </span>
                  {entryTypes[filters.type].plural}
                  <X size={15} aria-hidden="true" />
                </button>
              )}
              {filters.categoryId && (
                <button
                  type="button"
                  onClick={() => update({ ...filters, categoryId: undefined })}
                >
                  <span className="sr-only">Remove category filter: </span>
                  {selectedCategory?.name ?? "Selected category"}
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          {search.isError ? (
            <div className="search-result-state">
              <p role="alert">
                {
                  entryError(search.error, "Could not load search results.")
                    .message
                }
              </p>
              <button
                type="button"
                className="auth-secondary"
                disabled={search.isFetching}
                onClick={() => void search.refetch()}
              >
                Try again
              </button>
            </div>
          ) : search.isPending || (search.isFetching && search.isStale) ? (
            <div
              className="search-result-state search-loading"
              aria-hidden="true"
            >
              <span />
              <span />
              <span />
            </div>
          ) : results.length > 0 ? (
            <ul className="search-result-list" aria-label="Matching entries">
              {results.map((entry) => {
                const { Icon, label } = entryTypes[entry.type];
                return (
                  <li key={entry.id}>
                    <Link
                      className="search-result-link"
                      to={cabinetEntryLink(entry)}
                    >
                      <span
                        className="search-type-stamp"
                        data-entry-type={entry.type}
                        aria-hidden="true"
                      >
                        <Icon size={20} />
                      </span>
                      <span className="search-result-copy">
                        <strong>{entry.title}</strong>
                        <span className="search-result-location">
                          <span>{label}</span>
                          <span>
                            {entry.cabinetName} /{" "}
                            {readShelfLink(entry.shelfName)?.title ??
                              entry.shelfName}
                          </span>
                        </span>
                        {entry.descriptionExcerpt && (
                          <span className="search-result-excerpt">
                            {entry.descriptionExcerpt}
                          </span>
                        )}
                      </span>
                      <ChevronRight
                        className="search-result-arrow"
                        size={19}
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="search-result-state">
              <strong>
                {offset
                  ? "No entries on this page"
                  : filtered
                    ? "No matching entries"
                    : "Nothing saved yet"}
              </strong>
              <p>
                {offset
                  ? "Go back to the previous page."
                  : filtered
                    ? "Try another search or remove a filter."
                    : "Save something in a cabinet to find it here."}
              </p>
            </div>
          )}
          {(offset > 0 || nextOffset !== null) && (
            <nav className="search-pagination" aria-label="Search pages">
              <button
                className="auth-secondary"
                type="button"
                disabled={offset === 0 || search.isFetching}
                onClick={() => changePage(offsets.slice(0, -1))}
              >
                <ChevronLeft size={17} aria-hidden="true" /> Previous
              </button>
              <span>Page {offsets.length}</span>
              <button
                className="auth-secondary"
                type="button"
                disabled={
                  nextOffset === null || search.isFetching || search.isError
                }
                onClick={() =>
                  nextOffset !== null && changePage([...offsets, nextOffset])
                }
              >
                Next <ChevronRight size={17} aria-hidden="true" />
              </button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
