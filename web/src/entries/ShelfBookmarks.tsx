import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark as BookmarkIcon,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { BookmarkEditor } from "./BookmarkEditor";
import { EntryLabelsDisplay, OrganizeEntryButton } from "./EntryOrganization";
import {
  useEntryEmptyMessage,
  useShelfEntryDialog,
} from "./shelf-entry-context";
import { entryError } from "./entries-api";
import type { Bookmark, BookmarkFields } from "./entries-api";
import { useBookmarkAccess, useBookmarkList } from "./use-entries";
import "./shelf-bookmarks.css";

type BookmarkDialog =
  { kind: "add" } | { kind: "edit" | "trash"; bookmark: Bookmark };

type BookmarkAction =
  | { kind: "add"; fields: BookmarkFields }
  | { kind: "edit"; bookmark: Bookmark; fields: BookmarkFields }
  | { kind: "trash"; bookmark: Bookmark };

function BookmarkCard({
  bookmark,
  onEdit,
  onTrash,
}: {
  bookmark: Bookmark;
  onEdit: () => void;
  onTrash: () => void;
}) {
  return (
    <li className="bookmark-card">
      <div className="bookmark-card-heading">
        <span className="bookmark-card-badge" aria-hidden="true">
          <BookmarkIcon size={19} />
        </span>
        <div>
          <h4>{bookmark.title}</h4>
          <p>{bookmark.hostname}</p>
        </div>
      </div>
      {bookmark.description && (
        <p className="bookmark-card-description">{bookmark.description}</p>
      )}
      <EntryLabelsDisplay entry={bookmark} />
      <div className="cabinet-actions bookmark-card-actions">
        <a
          className="cabinet-button"
          href={bookmark.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-description="Opens in a new tab"
        >
          Open link <ExternalLink size={16} aria-hidden="true" />
        </a>
        <OrganizeEntryButton entry={bookmark} />
        <button
          type="button"
          className="cabinet-icon-button"
          aria-label={`Edit ${bookmark.title}`}
          title="Edit link"
          onClick={onEdit}
        >
          <Pencil size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="cabinet-icon-button"
          aria-label={`Move ${bookmark.title} to Trash`}
          title="Move to Trash"
          onClick={onTrash}
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

export function ShelfBookmarks({ shelfId }: { shelfId: string }) {
  const emptyMessage = useEntryEmptyMessage(
    "No links yet",
    "No links match these filters",
  );
  const headingId = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const restoreFocusToAdd = useRef(false);
  const queryClient = useQueryClient();
  const { client, shelfKey, trashKey } = useBookmarkAccess();
  const list = useBookmarkList({ shelfId });
  const { dialog, setDialog } = useShelfEntryDialog<BookmarkDialog | null>(
    "bookmark",
    null,
  );
  const [notice, setNotice] = useState<{ message: string; moved?: boolean }>();
  const action = useMutation({
    mutationFn: async (change: BookmarkAction) => {
      if (change.kind === "add") await client.create(shelfId, change.fields);
      else if (change.kind === "edit")
        await client.update(change.bookmark.id, change.fields);
      else await client.trash(change.bookmark.id);
    },
    onSuccess: async (_, change) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: shelfKey(shelfId),
        }),
        queryClient.invalidateQueries({ queryKey: trashKey, exact: true }),
      ]);
      if (change.kind === "trash") restoreFocusToAdd.current = true;
      setNotice({
        message:
          change.kind === "add"
            ? "Link saved."
            : change.kind === "edit"
              ? "Link updated."
              : `${change.bookmark.title} moved to Trash.`,
        moved: change.kind === "trash",
      });
      setDialog(null);
    },
  });

  useLayoutEffect(() => {
    if (!dialog && restoreFocusToAdd.current) {
      restoreFocusToAdd.current = false;
      addButton.current?.focus({ preventScroll: true });
    }
  }, [dialog]);

  function openDialog(next: BookmarkDialog | null) {
    action.reset();
    if (next) setNotice(undefined);
    setDialog(next);
  }

  const bookmarks = list.data?.pages.flatMap((page) => page.items) ?? [];
  const error = action.isError
    ? entryError(action.error, "Could not save that change. Try again.")
    : undefined;

  return (
    <section className="shelf-bookmarks" aria-labelledby={headingId}>
      <div className="shelf-bookmarks-header">
        <h3 id={headingId}>Saved links</h3>
        <button
          ref={addButton}
          type="button"
          className="cabinet-button cabinet-button-primary"
          onClick={() => openDialog({ kind: "add" })}
        >
          <Plus size={17} aria-hidden="true" /> Add link
        </button>
      </div>
      {notice && (
        <p className="cabinet-notice bookmark-notice" role="status">
          {notice.message}
          {notice.moved && (
            <>
              {" "}
              <Link to="/trash">Open Trash</Link>
            </>
          )}
        </p>
      )}
      {list.isPending && (
        <p className="cabinet-list-state" role="status">
          Loading links…
        </p>
      )}
      {list.isError && !list.isFetchNextPageError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {entryError(list.error, "Could not load links.").message}
          </p>
          <button
            type="button"
            className="cabinet-button"
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
          >
            Try again
          </button>
        </div>
      )}
      {list.isSuccess && bookmarks.length === 0 && (
        <div className="cabinet-empty bookmark-empty">
          <Link2 size={22} aria-hidden="true" /> <strong>{emptyMessage}</strong>
        </div>
      )}
      {bookmarks.length > 0 && (
        <ul className="shelf-bookmarks-list" aria-label="Bookmarks">
          {bookmarks.map((bookmark) => (
            <BookmarkCard
              key={bookmark.id}
              bookmark={bookmark}
              onEdit={() => openDialog({ kind: "edit", bookmark })}
              onTrash={() => openDialog({ kind: "trash", bookmark })}
            />
          ))}
        </ul>
      )}
      {list.isFetchNextPageError && (
        <p className="cabinet-error" role="alert">
          Could not load more links.
        </p>
      )}
      {list.hasNextPage && (
        <button
          type="button"
          className="cabinet-button bookmark-load-more"
          onClick={() => void list.fetchNextPage()}
          disabled={list.isFetching}
        >
          {list.isFetchingNextPage
            ? "Loading more…"
            : list.isFetchNextPageError
              ? "Try again"
              : "Load more links"}
        </button>
      )}
      {(dialog?.kind === "edit" || dialog?.kind === "add") && (
        <BookmarkEditor
          bookmark={dialog.kind === "edit" ? dialog.bookmark : undefined}
          pending={action.isPending}
          error={error}
          onClose={() => openDialog(null)}
          onChange={() => {
            if (action.isError) action.reset();
          }}
          onSave={(fields) => action.mutate({ ...dialog, fields })}
        />
      )}
      {dialog?.kind === "trash" && (
        <ConfirmCabinetAction
          title={`Move ${dialog.bookmark.title} to Trash?`}
          description="You can restore this link to the shelf from Trash."
          label="Move to Trash"
          pending={action.isPending}
          error={error?.message}
          onClose={() => openDialog(null)}
          onConfirm={() =>
            action.mutate({ kind: "trash", bookmark: dialog.bookmark })
          }
        />
      )}
    </section>
  );
}
