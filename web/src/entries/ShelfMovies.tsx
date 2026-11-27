import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Film, Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { MovieEditor } from "./MovieEditor";
import { EntryLabelsDisplay, OrganizeEntryButton } from "./EntryOrganization";
import {
  useEntryEmptyMessage,
  useShelfEntryDialog,
} from "./shelf-entry-context";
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
  | { kind: "edit"; id: string; fields: MovieFields }
  | { kind: "trash"; entry: Movie };

export function ShelfMovies({ shelfId }: { shelfId: string }) {
  const emptyMessage = useEntryEmptyMessage(
    "No movies or series yet",
    "No movies or series match these filters",
  );
  const id = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const { client, shelfKey, trashKey } = useMovieAccess();
  const list = useMovieList({ shelfId });
  const cache = useQueryClient();
  const { dialog, setDialog } = useShelfEntryDialog<Dialog | undefined>(
    "movie",
    undefined,
  );
  const [notice, setNotice] = useState<{ message: string; moved?: boolean }>();
  const mutation = useMutation({
    mutationFn: async (action: Action) => {
      if (action.kind === "add") await client.create(shelfId, action.fields);
      else if (action.kind === "edit")
        await client.update(action.id, action.fields);
      else await client.trash(action.entry.id);
    },
    onSuccess: async (_, action) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: shelfKey(shelfId) }),
        cache.invalidateQueries({ queryKey: trashKey }),
      ]);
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
      addButton.current?.focus({ preventScroll: true });
    }
  }, [dialog]);
  function open(next?: Dialog) {
    mutation.reset();
    setDialog(next);
    if (next) setNotice(undefined);
  }
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const error = mutation.isError
    ? entryError(mutation.error, "Could not save that change. Try again.")
    : undefined;

  return (
    <section className="shelf-bookmarks shelf-movies" aria-labelledby={id}>
      <div className="shelf-bookmarks-header">
        <h3 id={id}>Movies &amp; Series</h3>
        <button
          ref={addButton}
          type="button"
          className="cabinet-button cabinet-button-primary"
          onClick={() => open({ kind: "add" })}
        >
          <Plus size={16} aria-hidden="true" /> Add movie or series
        </button>
      </div>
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
            <li className="bookmark-card" key={entry.id}>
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
                <OrganizeEntryButton entry={entry} />
                <button
                  type="button"
                  className="cabinet-icon-button"
                  aria-label={`Edit ${entry.title}`}
                  onClick={() => open({ kind: "edit", entry })}
                >
                  <Pencil size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="cabinet-icon-button"
                  aria-label={`Move ${entry.title} to Trash`}
                  onClick={() => open({ kind: "trash", entry })}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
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
                ? { kind: "edit", id: dialog.entry.id, fields }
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
    </section>
  );
}
