import { useMutation } from "@tanstack/react-query";
import { ExternalLink, Film } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { MovieEditor } from "./MovieEditor";
import { EntryCardActions } from "./EntryCardActions";
import { EntryLabelsDisplay } from "./EntryOrganization";
import { ShelfInventoryGroup } from "./ShelfInventoryGroup";
import {
  useEntryEmptyMessage,
  useShelfEntryDialog,
} from "./shelf-entry-context";
import { useEntryChange } from "./use-entry-change";
import { entryError, watchStatuses } from "./entries-api";
import type { Movie, MovieFields } from "./entries-api";
import { useMovieAccess, useMovieList } from "./use-entries";
import "./shelf-bookmarks.css";
import "./shelf-movies.css";

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; entry: Movie }
  | { kind: "trash"; entry: Movie };
type Action =
  | { kind: "add"; fields: MovieFields }
  | { kind: "edit"; entry: Movie; fields: MovieFields }
  | { kind: "trash"; entry: Movie };

export function ShelfMovies({ shelfId }: { shelfId: string }) {
  const emptyMessage = useEntryEmptyMessage(
    "No movies or series yet",
    "No movies or series match these filters",
  );
  const id = useId();
  const restoreFocus = useRef(false);
  const access = useMovieAccess();
  const { client } = access;
  const showChange = useEntryChange(shelfId, access);
  const list = useMovieList({ shelfId });
  const { dialog, setDialog, focusAdd } = useShelfEntryDialog<
    Dialog | undefined
  >("movie", undefined);
  const [notice, setNotice] = useState<{ message: string; moved?: boolean }>();
  const mutation = useMutation({
    mutationFn: async (action: Action) => {
      if (action.kind === "add") return client.create(shelfId, action.fields);
      if (action.kind === "edit")
        return client.update(action.entry.id, action.fields);
      await client.trash(action.entry.id);
      return null;
    },
    onSuccess: async (saved, action) => {
      await showChange(saved, action.kind === "add" ? undefined : action.entry);
      setDialog(undefined);
      if (action.kind === "trash") {
        setNotice({
          moved: true,
          message: `${action.entry.title} moved to Trash.`,
        });
        restoreFocus.current = true;
      } else
        setNotice({
          message: action.kind === "add" ? "Entry saved." : "Entry updated.",
        });
    },
  });
  useLayoutEffect(() => {
    if (!dialog && restoreFocus.current) {
      restoreFocus.current = false;
      focusAdd?.();
    }
  }, [dialog, focusAdd]);
  function open(next?: Dialog) {
    mutation.reset();
    setDialog(next);
    if (next) setNotice(undefined);
  }
  const items = list.items;
  const error = mutation.isError
    ? entryError(mutation.error, "Could not save that change. Try again.")
    : undefined;

  return (
    <ShelfInventoryGroup
      id={id}
      type="movie"
      title="Movies & series"
      count={list.data ? items.length : undefined}
      hasMore={list.hasNextPage}
      pending={list.isPending}
      empty={list.isSuccess && items.length === 0 && !dialog && !notice}
      keepExpanded={list.isError || Boolean(dialog)}
      linkedState={list.linkedState}
    >
      {notice && (
        <p className="cabinet-notice bookmark-notice" role="status">
          {notice.message} {notice.moved && <Link to="/trash">Open Trash</Link>}
        </p>
      )}
      {list.isPending && (
        <p className="cabinet-list-state" role="status">
          Loading movies and series…
        </p>
      )}
      {list.isError && !list.isFetchNextPageError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {
              entryError(list.error, "Could not load movies and series.")
                .message
            }
          </p>
          <button
            type="button"
            className="cabinet-button"
            disabled={list.isFetching}
            onClick={() => void list.refetch()}
          >
            Try again
          </button>
        </div>
      )}
      {list.isSuccess && items.length === 0 && (
        <p className="cabinet-empty bookmark-empty">
          <Film size={20} aria-hidden="true" /> {emptyMessage}
        </p>
      )}
      {items.length > 0 && (
        <ul className="shelf-bookmarks-list" aria-label="Movies and series">
          {items.map((entry) => (
            <li
              className="bookmark-card"
              key={entry.id}
              data-entry-id={entry.id}
              tabIndex={-1}
            >
              <div className="movie-card-heading">
                <div className="movie-poster" aria-hidden="true">
                  <Film size={25} />
                  {entry.posterUrl && (
                    <img
                      key={entry.posterUrl}
                      src={entry.posterUrl}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(event) => {
                        event.currentTarget.hidden = true;
                      }}
                    />
                  )}
                </div>
                <div className="bookmark-card-heading">
                  <div>
                    <h4>{entry.title}</h4>
                    <p>
                      {entry.kind === "movie" ? "Movie" : "Series"} ·{" "}
                      {watchStatuses[entry.watchStatus]}
                    </p>
                  </div>
                </div>
              </div>
              {entry.description && (
                <p className="bookmark-card-description">{entry.description}</p>
              )}
              <EntryLabelsDisplay entry={entry} />
              <div className="cabinet-actions bookmark-card-actions">
                {entry.sourceUrl && (
                  <a
                    className="cabinet-button"
                    href={entry.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open page <ExternalLink size={15} aria-hidden="true" />
                  </a>
                )}
                <EntryCardActions
                  entry={entry}
                  onEdit={() => open({ kind: "edit", entry })}
                  onTrash={() => open({ kind: "trash", entry })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.isFetchNextPageError && (
        <p role="alert" className="cabinet-error">
          Could not load more entries.
        </p>
      )}
      {list.hasNextPage && (
        <button
          type="button"
          className="cabinet-button bookmark-load-more"
          disabled={list.isFetching}
          onClick={() => void list.fetchNextPage()}
        >
          {list.isFetchingNextPage
            ? "Loading more…"
            : list.isFetchNextPageError
              ? "Try again"
              : "Load more"}
        </button>
      )}
      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <MovieEditor
          movie={dialog.kind === "edit" ? dialog.entry : undefined}
          pending={mutation.isPending}
          error={error}
          onClose={() => open()}
          onSave={(fields) =>
            mutation.mutate(
              dialog.kind === "edit"
                ? { kind: "edit", entry: dialog.entry, fields }
                : { kind: "add", fields },
            )
          }
        />
      )}
      {dialog?.kind === "trash" && (
        <ConfirmCabinetAction
          title={`Move ${dialog.entry.title} to Trash?`}
          description="You can restore this entry to its shelf from Trash."
          label="Move to Trash"
          pending={mutation.isPending}
          error={error?.message}
          onClose={() => open()}
          onConfirm={() =>
            mutation.mutate({ kind: "trash", entry: dialog.entry })
          }
        />
      )}
    </ShelfInventoryGroup>
  );
}
