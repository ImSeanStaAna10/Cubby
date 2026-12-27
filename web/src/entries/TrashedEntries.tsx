import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark as BookmarkIcon,
  Film,
  Image as ImageIcon,
  Package,
  RotateCcw,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { withoutItem } from "../paged-list";
import type { PagedList } from "../paged-list";
import { EntryLabelsDisplay } from "./EntryOrganization";
import { entryError } from "./entries-api";
import type { Entry } from "./entries-api";
import type {
  useBookmarkAccess,
  useBookmarkList,
  useImageAccess,
  useImageList,
  useMovieAccess,
  useMovieList,
  useNoteAccess,
  useNoteList,
  usePhysicalItemAccess,
  usePhysicalItemList,
} from "./use-entries";

type TrashEntry = Pick<Entry, "id" | "shelfId" | "title">;
type TrashAction = { entry: TrashEntry; kind: "restore" | "purge" };
type TrashSection =
  | {
      type: "bookmark";
      query: ReturnType<typeof useBookmarkList>;
      access: ReturnType<typeof useBookmarkAccess>;
    }
  | {
      type: "note";
      query: ReturnType<typeof useNoteList>;
      access: ReturnType<typeof useNoteAccess>;
    }
  | {
      type: "movie";
      query: ReturnType<typeof useMovieList>;
      access: ReturnType<typeof useMovieAccess>;
    }
  | {
      type: "physical_item";
      query: ReturnType<typeof usePhysicalItemList>;
      access: ReturnType<typeof usePhysicalItemAccess>;
    }
  | {
      type: "image";
      query: ReturnType<typeof useImageList>;
      access: ReturnType<typeof useImageAccess>;
    };

const entryGroups = {
  bookmark: { label: "bookmarks", Icon: BookmarkIcon },
  note: { label: "notes", Icon: StickyNote },
  movie: { label: "movies and series", Icon: Film },
  physical_item: { label: "physical items", Icon: Package },
  image: { label: "images", Icon: ImageIcon },
} as const;

export function TrashedEntries({
  type,
  query,
  access: {
    client,
    shelfKey,
    shelfObjectsKey,
    trashKey,
    searchKey,
    analyticsKey,
  },
  visible,
  showEmpty,
}: TrashSection & { visible: boolean; showEmpty: boolean }) {
  const queryClient = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [confirm, setConfirm] = useState<TrashEntry | null>(null);
  const [notice, setNotice] = useState("");
  const { label, Icon } = entryGroups[type];
  const headingId = `trashed-${type}-heading`;

  const action = useMutation({
    mutationFn: ({ entry, kind }: TrashAction) =>
      kind === "restore" ? client.restore(entry.id) : client.purge(entry.id),
    onError: (_, { kind }) => {
      if (type === "image" && kind === "purge") {
        void queryClient.invalidateQueries({ queryKey: trashKey, exact: true });
      }
    },
    onSuccess: async (_, { entry, kind }) => {
      await queryClient.cancelQueries({ queryKey: trashKey });
      queryClient.setQueryData<PagedList<Entry>>(trashKey, (list) =>
        withoutItem(list, entry.id),
      );
      for (const queryKey of [
        trashKey,
        shelfKey(entry.shelfId),
        shelfObjectsKey(entry.shelfId),
        searchKey,
        analyticsKey,
      ])
        void queryClient.invalidateQueries({ queryKey });
      setConfirm(null);
      setNotice(
        kind === "restore"
          ? `${entry.title} was restored to its shelf.`
          : `${entry.title} was permanently deleted.`,
      );
    },
  });

  useEffect(() => {
    if (notice && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [notice]);

  function begin(entry: TrashEntry, kind: TrashAction["kind"]) {
    action.reset();
    setNotice("");
    if (kind === "purge") setConfirm(entry);
    else action.mutate({ entry, kind });
  }

  const items = query.data?.pages.flatMap<Entry>(({ items }) => items) ?? [];
  const actionError = action.isError
    ? entryError(action.error, "Could not complete that change. Try again.")
        .message
    : undefined;

  if (
    !visible ||
    (!showEmpty &&
      !items.length &&
      !query.hasNextPage &&
      !query.isError &&
      !actionError &&
      !action.isPending &&
      !notice &&
      !confirm)
  ) {
    return null;
  }

  return (
    <section
      className="content-panel cabinet-panel cabinet-recovery-panel"
      aria-labelledby={headingId}
    >
      <div className="panel-heading">
        <span className="section-icon cabinet-section-icon" aria-hidden="true">
          <Icon size={22} />
        </span>
        <h2 ref={heading} id={headingId} tabIndex={-1}>
          Trashed {label}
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
          Loading trashed {label}…
        </p>
      )}
      {query.isError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {
              entryError(query.error, `Could not load trashed ${label}.`)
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
      {showEmpty && query.isSuccess && items.length === 0 && (
        <div className="cabinet-empty">
          <Icon size={26} aria-hidden="true" />
          <strong>No trashed {label}</strong>
        </div>
      )}
      {items.length > 0 && (
        <ul className="cabinet-trash-list">
          {items.map((entry) => (
            <li className="cabinet-trash-row" key={entry.id}>
              <span
                className="section-icon cabinet-section-icon"
                aria-hidden="true"
              >
                <Icon size={21} />
              </span>
              <div className="cabinet-trash-name">
                <h3>{entry.title}</h3>
                <EntryLabelsDisplay entry={entry} />
                {entry.type === "bookmark" && <p>{entry.hostname}</p>}
                {entry.type === "physical_item" && (
                  <p>
                    Quantity {entry.quantity} · {entry.condition}
                  </p>
                )}
                {entry.type === "image" && entry.purgePending && (
                  <p>Deletion started. Retry permanent deletion.</p>
                )}
                {entry.trashedAt && (
                  <p>
                    Moved on{" "}
                    <time dateTime={entry.trashedAt}>
                      {new Date(entry.trashedAt).toLocaleDateString(undefined, {
                        dateStyle: "medium",
                      })}
                    </time>
                  </p>
                )}
              </div>
              <div className="cabinet-actions">
                <button
                  className="cabinet-button trash-restore-button"
                  type="button"
                  aria-label={`Restore ${entry.title}`}
                  disabled={
                    action.isPending ||
                    (entry.type === "image" && entry.purgePending)
                  }
                  onClick={() => begin(entry, "restore")}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  {action.isPending &&
                  action.variables?.kind === "restore" &&
                  action.variables.entry.id === entry.id
                    ? "Restoring…"
                    : "Restore"}
                </button>
                <button
                  className="cabinet-button cabinet-button-danger"
                  type="button"
                  aria-label={`Delete ${entry.title} permanently`}
                  disabled={action.isPending}
                  onClick={() => begin(entry, "purge")}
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
          {query.isFetchingNextPage ? "Loading…" : `Load more ${label}`}
        </button>
      )}
      {confirm && (
        <ConfirmCabinetAction
          title={`Delete ${confirm.title} permanently?`}
          description={
            type === "image"
              ? "This permanently deletes the entry and its image."
              : `This permanently removes the ${type} from Cubby.`
          }
          label="Delete permanently"
          danger
          pending={action.isPending}
          error={actionError}
          onClose={() => {
            setConfirm(null);
            action.reset();
          }}
          onConfirm={() => action.mutate({ entry: confirm, kind: "purge" })}
        />
      )}
    </section>
  );
}
