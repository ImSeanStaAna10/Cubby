import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tags } from "lucide-react";
import { useContext, useId, useState } from "react";
import type { FormEvent } from "react";
import { CabinetDialog } from "../cabinets/CabinetDialog";
import { cabinetErrorMessage } from "../cabinets/cabinets-api";
import { useCabinetAccess, useCabinetList } from "../cabinets/use-cabinets";
import { entryError } from "./entries-api";
import type { Entry, EntryLabels } from "./entries-api";
import { ShelfEntryContext } from "./shelf-entry-context";
import { useEntryOrganization } from "./use-entries";

const entryDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export function EntryLabelsDisplay({ entry }: { entry: Entry }) {
  return entry.category || entry.tags?.length ? (
    <ul className="entry-labels" aria-label="Category and tags">
      {entry.category && (
        <li className="entry-category">{entry.category.name}</li>
      )}
      {entry.tags?.map((tag) => (
        <li key={tag.id}>{tag.name}</li>
      ))}
    </ul>
  ) : null;
}

export function OrganizeEntryButton({ entry }: { entry: Entry }) {
  const context = useContext(ShelfEntryContext);
  if (!context) return null;
  return (
    <button
      type="button"
      className="cabinet-icon-button"
      aria-label={`Organize ${entry.title}`}
      title="Category, tags, and shelf"
      onClick={() => context.organize(entry)}
    >
      <Tags size={17} aria-hidden="true" />
    </button>
  );
}

export function EntryOrganizer({
  entry,
  cabinetId,
  labels,
  onClose,
  onComplete,
}: {
  entry: Entry;
  cabinetId: string;
  labels?: EntryLabels;
  onClose: () => void;
  onComplete: (message: string) => void;
}) {
  const id = useId();
  const [category, setCategory] = useState(entry.category?.name ?? "");
  const [tags, setTags] = useState(
    entry.tags?.map((tag) => tag.name).join(", ") ?? "",
  );
  const [moving, setMoving] = useState(false);
  const { client, scopeKey } = useEntryOrganization();
  const cache = useQueryClient();
  const action = useMutation({
    mutationFn: (
      change: { shelfId: string } | { category: string | null; tags: string[] },
    ) =>
      "shelfId" in change
        ? client.move(entry.id, change.shelfId)
        : client.classify(entry.id, change.category, change.tags),
    onSuccess: async (_, change) => {
      await cache.invalidateQueries({ queryKey: scopeKey });
      onComplete(
        "shelfId" in change
          ? `${entry.title} moved to the selected shelf.`
          : "Entry labels updated.",
      );
    },
  });
  const error = action.isError
    ? entryError(action.error, "Could not save that change. Try again.")
    : undefined;

  function saveLabels(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action.isPending) return;
    action.mutate({
      category: category.trim() || null,
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
  }

  return (
    <CabinetDialog
      title={`Organize ${entry.title}`}
      pending={action.isPending}
      onClose={onClose}
    >
      <p className="cabinet-description">
        Added{" "}
        <time dateTime={entry.createdAt}>
          {entryDate.format(new Date(entry.createdAt))}
        </time>
        {" · Updated "}
        <time dateTime={entry.updatedAt}>
          {entryDate.format(new Date(entry.updatedAt))}
        </time>
      </p>
      {moving ? (
        <MoveForm
          entry={entry}
          cabinetId={cabinetId}
          pending={action.isPending}
          onMove={(shelfId) => action.mutate({ shelfId })}
        />
      ) : (
        <form className="cabinet-form" onSubmit={saveLabels}>
          <label className="cabinet-field">
            Category
            <input
              type="text"
              value={category}
              list={`${id}-categories`}
              disabled={action.isPending}
              aria-invalid={error?.field === "category" || undefined}
              aria-describedby={
                error?.field === "category" ? `${id}-error` : undefined
              }
              onChange={(event) => {
                setCategory(event.target.value);
                action.reset();
              }}
            />
          </label>
          <datalist id={`${id}-categories`}>
            {labels?.categories.map((label) => (
              <option key={label.id} value={label.name} />
            ))}
          </datalist>
          <label className="cabinet-field">
            Tags
            <input
              type="text"
              value={tags}
              disabled={action.isPending}
              aria-invalid={error?.field === "tags" || undefined}
              aria-describedby={
                error?.field === "tags" ? `${id}-error` : `${id}-hint`
              }
              onChange={(event) => {
                setTags(event.target.value);
                action.reset();
              }}
            />
          </label>
          <p id={`${id}-hint`} className="bookmark-field-hint">
            Separate tags with commas.
          </p>
          <div className="cabinet-actions">
            <button
              type="submit"
              className="cabinet-button cabinet-button-primary"
              disabled={action.isPending}
            >
              Save labels
            </button>
          </div>
        </form>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="cabinet-error">
          {error.message}
        </p>
      )}
      <div className="cabinet-actions cabinet-dialog-actions">
        <button
          type="button"
          className="cabinet-button"
          data-dialog-cancel
          disabled={action.isPending}
          onClick={onClose}
        >
          Close
        </button>
        <button
          type="button"
          className="cabinet-button"
          disabled={action.isPending}
          onClick={() => {
            setMoving(!moving);
            action.reset();
          }}
        >
          {moving ? "Back to labels" : "Move to another shelf"}
        </button>
      </div>
    </CabinetDialog>
  );
}

function MoveForm({
  entry,
  cabinetId,
  pending,
  onMove,
}: {
  entry: Entry;
  cabinetId: string;
  pending: boolean;
  onMove: (shelfId: string) => void;
}) {
  const [cabinet, setCabinet] = useState(cabinetId);
  const [shelf, setShelf] = useState("");
  const cabinets = useCabinetList("active");
  const { client, cabinetKey } = useCabinetAccess();
  const shelves = useQuery({
    queryKey: [...cabinetKey(cabinet), "shelves"],
    queryFn: ({ signal }) => client.shelves(cabinet, signal),
    enabled: Boolean(cabinet),
    retry: false,
    staleTime: 30_000,
  });
  const targets = shelves.data?.filter(({ id }) => id !== entry.shelfId) ?? [];
  const cabinetRows = cabinets.data?.pages.flatMap(({ items }) => items) ?? [];
  return (
    <form
      className="cabinet-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (shelf && !pending) onMove(shelf);
      }}
    >
      <label className="cabinet-field">
        Destination cabinet
        <select
          disabled={pending || cabinets.isPending}
          value={cabinet}
          onChange={(event) => {
            setCabinet(event.target.value);
            setShelf("");
          }}
        >
          <option value="">Choose a cabinet</option>
          {!cabinetRows.some(({ id }) => id === cabinetId) && (
            <option value={cabinetId}>Current cabinet</option>
          )}
          {cabinetRows.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {cabinets.isPending && <p role="status">Loading cabinets…</p>}
      {cabinets.isError && (
        <div>
          <p className="cabinet-error" role="alert">
            {cabinetErrorMessage(cabinets.error, "Could not load cabinets.")}
          </p>
          <button
            type="button"
            className="cabinet-button"
            onClick={() => void cabinets.refetch()}
          >
            Retry cabinets
          </button>
        </div>
      )}
      {cabinets.hasNextPage && (
        <button
          type="button"
          className="cabinet-button"
          disabled={cabinets.isFetching}
          onClick={() => void cabinets.fetchNextPage()}
        >
          Load more cabinets
        </button>
      )}
      <label className="cabinet-field">
        Destination shelf
        <select
          disabled={pending || shelves.isPending || shelves.isError}
          value={shelf}
          onChange={(event) => setShelf(event.target.value)}
        >
          <option value="">Choose a shelf</option>
          {targets.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {cabinet && shelves.isPending && <p role="status">Loading shelves…</p>}
      {shelves.isSuccess && !targets.length && (
        <p role="status">No other active shelves in this cabinet.</p>
      )}
      {shelves.isError && (
        <div>
          <p className="cabinet-error" role="alert">
            {cabinetErrorMessage(shelves.error, "Could not load shelves.")}
          </p>
          <button
            type="button"
            className="cabinet-button"
            onClick={() => void shelves.refetch()}
          >
            Retry shelves
          </button>
        </div>
      )}
      <button
        type="submit"
        className="cabinet-button cabinet-button-primary"
        disabled={!shelf || pending}
      >
        Move entry
      </button>
    </form>
  );
}
