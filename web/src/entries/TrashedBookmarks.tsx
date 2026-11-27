import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark as BookmarkIcon, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { bookmarkError } from "./bookmarks-api";
import type { Bookmark } from "./bookmarks-api";
import { useBookmarkAccess } from "./use-bookmarks";
import type { useBookmarkList } from "./use-bookmarks";

type TrashedBookmark = Pick<Bookmark, "id" | "shelfId" | "title">;
type TrashAction = { bookmark: TrashedBookmark; kind: "restore" | "purge" };

export function TrashedBookmarks({
  query,
}: {
  query: ReturnType<typeof useBookmarkList>;
}) {
  const { client, shelfKey, trashKey } = useBookmarkAccess();
  const queryClient = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [confirm, setConfirm] = useState<TrashedBookmark | null>(null);
  const [notice, setNotice] = useState("");

  const action = useMutation({
    mutationFn: ({ bookmark, kind }: TrashAction) =>
      kind === "restore"
        ? client.restore(bookmark.id)
        : client.purge(bookmark.id),
    onSuccess: async (_, { bookmark, kind }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: shelfKey(bookmark.shelfId),
          exact: true,
        }),
        queryClient.invalidateQueries({ queryKey: trashKey, exact: true }),
      ]);
      setConfirm(null);
      setNotice(
        kind === "restore"
          ? `${bookmark.title} was restored to its shelf.`
          : `${bookmark.title} was permanently deleted.`,
      );
    },
  });

  useEffect(() => {
    if (notice && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [notice]);

  function begin(bookmark: TrashedBookmark, kind: TrashAction["kind"]) {
    action.reset();
    setNotice("");
    if (kind === "purge") setConfirm(bookmark);
    else action.mutate({ bookmark, kind });
  }

  const items = query.data?.pages.flatMap(({ items }) => items) ?? [];
  const actionError = action.isError
    ? bookmarkError(action.error, "Could not complete that change. Try again.")
        .message
    : undefined;

  return (
    <section
      className="content-panel cabinet-panel cabinet-recovery-panel"
      aria-labelledby="trashed-bookmarks-heading"
    >
      <div className="panel-heading">
        <span className="section-icon cabinet-section-icon" aria-hidden="true">
          <BookmarkIcon size={22} />
        </span>
        <h2 ref={heading} id="trashed-bookmarks-heading" tabIndex={-1}>
          Trashed bookmarks
        </h2>
      </div>
      {notice && (
        <p className="cabinet-notice" role="status">
          {notice}
        </p>
      )}
      {actionError && !confirm && (
        <p className="cabinet-error" role="alert">
          {actionError}
        </p>
      )}
      {query.isPending && (
        <p className="cabinet-list-state" role="status">
          Loading trashed bookmarks…
        </p>
      )}
      {query.isError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {
              bookmarkError(query.error, "Could not load trashed bookmarks.")
                .message
            }
          </p>
          <button
            className="cabinet-button"
            type="button"
            disabled={query.isFetching}
            onClick={() => {
              if (query.isFetchNextPageError) void query.fetchNextPage();
              else void query.refetch();
            }}
          >
            Try again
          </button>
        </div>
      )}
      {query.isSuccess && items.length === 0 && (
        <div className="cabinet-empty">
          <BookmarkIcon size={26} aria-hidden="true" />
          <strong>No trashed bookmarks</strong>
        </div>
      )}
      {items.length > 0 && (
        <ul className="cabinet-trash-list">
          {items.map((bookmark) => (
            <li className="cabinet-trash-row" key={bookmark.id}>
              <span
                className="section-icon cabinet-section-icon"
                aria-hidden="true"
              >
                <BookmarkIcon size={21} />
              </span>
              <div className="cabinet-trash-name">
                <h3>{bookmark.title}</h3>
                <p>{bookmark.hostname}</p>
                {bookmark.trashedAt && (
                  <p>
                    Moved on{" "}
                    <time dateTime={bookmark.trashedAt}>
                      {new Date(bookmark.trashedAt).toLocaleDateString(
                        undefined,
                        { dateStyle: "medium" },
                      )}
                    </time>
                  </p>
                )}
              </div>
              <div className="cabinet-actions">
                <button
                  className="cabinet-button"
                  type="button"
                  aria-label={`Restore ${bookmark.title}`}
                  disabled={action.isPending}
                  onClick={() => begin(bookmark, "restore")}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  {action.isPending &&
                  action.variables?.kind === "restore" &&
                  action.variables.bookmark.id === bookmark.id
                    ? "Restoring…"
                    : "Restore"}
                </button>
                <button
                  className="cabinet-button cabinet-button-danger"
                  type="button"
                  aria-label={`Delete ${bookmark.title} permanently`}
                  disabled={action.isPending}
                  onClick={() => begin(bookmark, "purge")}
                >
                  <Trash2 size={16} aria-hidden="true" /> Delete permanently
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage && !query.isFetchNextPageError && (
        <button
          className="cabinet-button cabinet-more"
          type="button"
          disabled={query.isFetching}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading…" : "Load more bookmarks"}
        </button>
      )}
      {confirm && (
        <ConfirmCabinetAction
          title={`Delete ${confirm.title} permanently?`}
          description="This permanently removes the bookmark from Cubby."
          label="Delete permanently"
          danger
          pending={action.isPending}
          error={actionError}
          onClose={() => {
            setConfirm(null);
            action.reset();
          }}
          onConfirm={() => action.mutate({ bookmark: confirm, kind: "purge" })}
        />
      )}
    </section>
  );
}
