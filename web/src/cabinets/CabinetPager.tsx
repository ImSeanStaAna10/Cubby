import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";
import type { useCabinetList } from "./use-cabinets";

export type Pagination = { index: number; onChange: (index: number) => void };

export function currentPageIndex(
  query: ReturnType<typeof useCabinetList>,
  { index }: Pagination,
) {
  const pages = query.data?.pages.length ?? 0;
  return Math.min(index, Math.max(0, pages - 1));
}

export function CabinetPager({
  query,
  pagination,
}: {
  query: ReturnType<typeof useCabinetList>;
  pagination: Pagination;
}) {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const lastPage = Math.max(0, (query.data?.pages.length ?? 0) - 1);
  const currentPage = currentPageIndex(query, pagination);
  const nextUnavailable =
    currentPage === lastPage && (!query.hasNextPage || query.isFetching);

  if (lastPage === 0 && !query.hasNextPage) return null;

  async function nextPage() {
    if (nextUnavailable) return;
    if (currentPage === lastPage) {
      const result = await query.fetchNextPage({ cancelRefetch: false });
      if (result.isError || !result.data?.pages[currentPage + 1]?.items.length)
        return;
    }
    if (mounted.current) pagination.onChange(currentPage + 1);
  }

  return (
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
  );
}
