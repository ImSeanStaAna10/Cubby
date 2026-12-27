import type { ReactNode } from "react";
import { currentPageIndex } from "./CabinetPager";
import type { Pagination } from "./CabinetPager";
import { cabinetErrorMessage } from "./cabinets-api";
import type { Cabinet, CabinetListKind } from "./cabinets-api";
import type { useCabinetList } from "./use-cabinets";

export function CabinetCollection({
  kind,
  query,
  empty,
  placeholder,
  children,
  pagination,
}: {
  kind: CabinetListKind;
  query: ReturnType<typeof useCabinetList>;
  empty: ReactNode;
  placeholder?: ReactNode;
  children: (items: Cabinet[]) => ReactNode;
  pagination: Pagination;
}) {
  const items =
    query.data?.pages[currentPageIndex(query, pagination)]?.items ?? [];
  const label = kind === "active" ? "your cabinets" : "Trash";

  if (query.isPending)
    return (
      <>
        <p
          className={placeholder ? "sr-only" : "cabinet-list-state"}
          role="status"
        >
          Loading {label}…
        </p>
        {placeholder}
      </>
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
      {query.isFetchNextPageError && (
        <p role="alert" className="cabinet-list-state">
          Could not load the next page. Use Next to try again.
        </p>
      )}
      {items.length > 0 ? children(items) : !query.isError && empty}
    </>
  );
}
