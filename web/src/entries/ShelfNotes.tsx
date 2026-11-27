import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, StickyNote, Trash2 } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CabinetDialog, ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { NoteEditor } from "./NoteEditor";
import { EntryLabelsDisplay, OrganizeEntryButton } from "./EntryOrganization";
import {
  useEntryEmptyMessage,
  useShelfEntryDialog,
} from "./shelf-entry-context";
import { entryError } from "./entries-api";
import type { Note, NoteFields } from "./entries-api";
import { useNoteAccess, useNoteList } from "./use-entries";
import "./shelf-bookmarks.css";
import "./shelf-notes.css";

type NoteDialog =
  | { kind: "add" }
  | { kind: "read"; note: Note }
  | { kind: "edit"; note: Note }
  | { kind: "trash"; note: Note };

type NoteAction =
  | { kind: "add"; fields: NoteFields }
  | { kind: "edit"; note: Note; fields: NoteFields }
  | { kind: "trash"; note: Note };

export function ShelfNotes({ shelfId }: { shelfId: string }) {
  const emptyMessage = useEntryEmptyMessage(
    "No notes yet",
    "No notes match these filters",
  );
  const headingId = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const restoreFocusToAdd = useRef(false);
  const queryClient = useQueryClient();
  const { client, shelfKey, trashKey } = useNoteAccess();
  const list = useNoteList({ shelfId });
  const { dialog, setDialog } = useShelfEntryDialog<NoteDialog | null>(
    "note",
    null,
  );
  const [notice, setNotice] = useState<{ message: string; moved?: boolean }>();
  const action = useMutation({
    mutationFn: async (change: NoteAction) => {
      if (change.kind === "add") await client.create(shelfId, change.fields);
      else if (change.kind === "edit")
        await client.update(change.note.id, change.fields);
      else await client.trash(change.note.id);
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
            ? "Note saved."
            : change.kind === "edit"
              ? "Note updated."
              : `${change.note.title} moved to Trash.`,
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

  function openDialog(next: NoteDialog | null) {
    action.reset();
    if (next) setNotice(undefined);
    setDialog(next);
  }

  const notes = list.data?.pages.flatMap((page) => page.items) ?? [];
  const error = action.isError
    ? entryError(action.error, "Could not save that change. Try again.")
    : undefined;

  return (
    <section
      className="shelf-bookmarks shelf-notes"
      aria-labelledby={headingId}
    >
      <div className="shelf-bookmarks-header">
        <h3 id={headingId}>Notes</h3>
        <button
          ref={addButton}
          type="button"
          className="cabinet-button cabinet-button-primary"
          onClick={() => openDialog({ kind: "add" })}
        >
          <Plus size={17} aria-hidden="true" /> Add note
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
          Loading notes…
        </p>
      )}
      {list.isError && !list.isFetchNextPageError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {entryError(list.error, "Could not load notes.").message}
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
      {list.isSuccess && notes.length === 0 && (
        <div className="cabinet-empty bookmark-empty">
          <StickyNote size={22} aria-hidden="true" />{" "}
          <strong>{emptyMessage}</strong>
        </div>
      )}
      {notes.length > 0 && (
        <ul className="shelf-bookmarks-list" aria-label="Notes">
          {notes.map((note) => (
            <li className="bookmark-card note-card" key={note.id}>
              <div className="bookmark-card-heading">
                <span className="bookmark-card-badge" aria-hidden="true">
                  <StickyNote size={19} />
                </span>
                <h4>{note.title}</h4>
              </div>
              <p className="note-body note-preview">{note.description}</p>
              <EntryLabelsDisplay entry={note} />
              <div className="cabinet-actions bookmark-card-actions">
                <button
                  type="button"
                  className="cabinet-button note-read-button"
                  aria-label={`Read ${note.title}`}
                  onClick={() => openDialog({ kind: "read", note })}
                >
                  Read note
                </button>
                <OrganizeEntryButton entry={note} />
                <button
                  type="button"
                  className="cabinet-icon-button"
                  aria-label={`Edit ${note.title}`}
                  title="Edit note"
                  onClick={() => openDialog({ kind: "edit", note })}
                >
                  <Pencil size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="cabinet-icon-button"
                  aria-label={`Move ${note.title} to Trash`}
                  title="Move to Trash"
                  onClick={() => openDialog({ kind: "trash", note })}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.isFetchNextPageError && (
        <p className="cabinet-error" role="alert">
          Could not load more notes.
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
              : "Load more notes"}
        </button>
      )}
      {dialog?.kind === "read" && (
        <CabinetDialog
          title={dialog.note.title}
          pending={false}
          onClose={() => openDialog(null)}
        >
          <p className="note-body">{dialog.note.description}</p>
          <div className="cabinet-actions cabinet-dialog-actions">
            <button
              type="button"
              className="cabinet-button"
              data-dialog-cancel
              onClick={() => openDialog(null)}
            >
              Done
            </button>
          </div>
        </CabinetDialog>
      )}
      {(dialog?.kind === "edit" || dialog?.kind === "add") && (
        <NoteEditor
          note={dialog.kind === "edit" ? dialog.note : undefined}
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
          title={`Move ${dialog.note.title} to Trash?`}
          description="You can restore this note to the shelf from Trash."
          label="Move to Trash"
          pending={action.isPending}
          error={error?.message}
          onClose={() => openDialog(null)}
          onConfirm={() => action.mutate({ kind: "trash", note: dialog.note })}
        />
      )}
    </section>
  );
}
