import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { cabinetErrorMessage } from "./cabinets-api";
import type { Cabinet, CabinetListKind } from "./cabinets-api";
import type { useCabinetList } from "./use-cabinets";

export function CabinetCollection({
  kind,
  query,
  empty,
  children,
  pagination,
}: {
  kind: CabinetListKind;
  query: ReturnType<typeof useCabinetList>;
  empty: ReactNode;
  children: (items: Cabinet[]) => ReactNode;
  pagination: { index: number; onChange: (index: number) => void };
}) {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const pages = query.data?.pages ?? [];
  const lastPage = Math.max(0, pages.length - 1);
  const currentPage = Math.min(pagination.index, lastPage);
  const items = pages[currentPage]?.items ?? [];
  const label = kind === "active" ? "your cabinets" : "Trash";
  const nextUnavailable =
    currentPage === lastPage && (!query.hasNextPage || query.isFetching);

  async function nextPage() {
    if (nextUnavailable) return;
    if (currentPage === lastPage) {
      const result = await query.fetchNextPage({ cancelRefetch: false });
      if (result.isError || !result.data?.pages[currentPage + 1]?.items.length)
        return;
    }
    if (mounted.current) pagination.onChange(currentPage + 1);
  }

  if (query.isPending)
    return (
      <p className="cabinet-list-state" role="status">
        Loading {label}…
      </p>
    );

  return (
    <>
      {query.isError && !query.isFetchNextPageError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {cabinetErrorMessage(query.error, `Could not load ${label}.`)}
          </p>
          <button
            className="cabinet-button"
            disabled={query.isFetching}
            type="button"
            onClick={() => void query.refetch()}
          >
            Try again
          </button>
        </div>
      )}
      {(lastPage > 0 || query.hasNextPage) && (
        <nav className="cabinet-page-picker" aria-label="Cabinet pages">
          <button
            className="cabinet-icon-button"
            type="button"
            aria-label="Previous cabinet page"
            aria-disabled={currentPage === 0 || query.isFetchingNextPage}
            onClick={() => {
              if (currentPage > 0 && !query.isFetchingNextPage)
                pagination.onChange(currentPage - 1);
            }}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span role="status">
            {query.isFetchingNextPage
              ? "Loading next page…"
              : `Page ${currentPage + 1}`}
          </span>
          <button
            className="cabinet-icon-button"
            type="button"
            aria-label="Next cabinet page"
            aria-disabled={nextUnavailable}
            onClick={() => void nextPage()}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </nav>
      )}
      {query.isFetchNextPageError && (
        <p role="alert" className="cabinet-list-state">
          Could not load the next page. Use Next to try again.
        </p>
      )}
      {items.length > 0 ? children(items) : !query.isError && empty}
    </>
  );
}
