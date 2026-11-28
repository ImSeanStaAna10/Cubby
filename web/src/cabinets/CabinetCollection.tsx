import type { ReactNode } from "react";
import { cabinetErrorMessage } from "./cabinets-api";
import type { Cabinet, CabinetListKind } from "./cabinets-api";
import type { useCabinetList } from "./use-cabinets";

export function CabinetCollection({
  kind,
  query,
  empty,
  children,
}: {
  kind: CabinetListKind;
  query: ReturnType<typeof useCabinetList>;
  empty: ReactNode;
  children: (items: Cabinet[]) => ReactNode;
}) {
  const items = query.data?.pages.flatMap(({ items }) => items) ?? [];
  const label = kind === "active" ? "your cabinets" : "Trash";

  if (query.isPending)
    return (
      <p className="cabinet-list-state" role="status">
        Loading {label}…
      </p>
    );

  return (
    <>
      {query.isError && (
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
      {items.length > 0 ? children(items) : !query.isError && empty}
      {query.hasNextPage && (
        <button
          className="cabinet-button cabinet-more"
          type="button"
          disabled={query.isFetching}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading…" : "Load more"}
        </button>
      )}
    </>
  );
}
