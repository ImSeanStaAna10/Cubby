import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Package } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { PhysicalItemEditor } from "./PhysicalItemEditor";
import { EntryCardActions } from "./EntryCardActions";
import { EntryLabelsDisplay } from "./EntryOrganization";
import { ShelfInventoryGroup } from "./ShelfInventoryGroup";
import {
  useEntryEmptyMessage,
  useShelfEntryDialog,
} from "./shelf-entry-context";
import { entryError } from "./entries-api";
import type { PhysicalItem, PhysicalItemFields } from "./entries-api";
import { usePhysicalItemAccess, usePhysicalItemList } from "./use-entries";
import "./shelf-bookmarks.css";
import "./shelf-physical-items.css";

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; item: PhysicalItem }
  | { kind: "trash"; item: PhysicalItem };
type Change =
  | { kind: "save"; item?: PhysicalItem; fields: PhysicalItemFields }
  | { kind: "trash"; item: PhysicalItem };

export function ShelfPhysicalItems({ shelfId }: { shelfId: string }) {
  const emptyMessage = useEntryEmptyMessage(
    "No physical items yet",
    "No physical items match these filters",
  );
  const id = useId();
  const restoreFocus = useRef(false);
  const {
    client,
    shelfKey,
    shelfObjectsKey,
    trashKey,
    searchKey,
    analyticsKey,
  } = usePhysicalItemAccess();
  const list = usePhysicalItemList({ shelfId });
  const cache = useQueryClient();
  const { dialog, setDialog, focusAdd } = useShelfEntryDialog<
    Dialog | undefined
  >("physical_item", undefined);
  const [notice, setNotice] = useState<{ message: string; moved?: boolean }>();
  const mutation = useMutation({
    mutationFn: async (change: Change) => {
      if (change.kind === "trash") await client.trash(change.item.id);
      else if (change.item) await client.update(change.item.id, change.fields);
      else await client.create(shelfId, change.fields);
    },
    onSuccess: async (_, change) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: searchKey }),
        cache.invalidateQueries({ queryKey: analyticsKey }),
        cache.invalidateQueries({ queryKey: shelfObjectsKey(shelfId) }),
        cache.invalidateQueries({ queryKey: shelfKey(shelfId) }),
        cache.invalidateQueries({ queryKey: trashKey, exact: true }),
      ]);
      if (change.kind === "trash") {
        restoreFocus.current = true;
        setNotice({
          message: `${change.item.title} moved to Trash.`,
          moved: true,
        });
      } else {
        setNotice({ message: change.item ? "Item updated." : "Item saved." });
      }
      setDialog(undefined);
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
    if (next) setNotice(undefined);
    setDialog(next);
  }

  const items = list.items;
  const error = mutation.isError
    ? entryError(mutation.error, "Could not save that change. Try again.")
    : undefined;
  return (
    <ShelfInventoryGroup
      id={id}
      type="physical_item"
      title="Physical items"
      count={list.data ? items.length : undefined}
      hasMore={list.hasNextPage}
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
          Loading items…
        </p>
      )}
      {list.isError && !list.isFetchNextPageError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {entryError(list.error, "Could not load items.").message}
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
          <Package size={20} aria-hidden="true" /> {emptyMessage}
        </p>
      )}
      {items.length > 0 && (
        <ul className="shelf-bookmarks-list" aria-label="Physical items">
          {items.map((item) => (
            <li
              className="bookmark-card"
              key={item.id}
              data-entry-id={item.id}
              tabIndex={-1}
            >
              <div className="bookmark-card-heading">
                <span className="bookmark-card-badge" aria-hidden="true">
                  <Package size={19} />
                </span>
                <div>
                  <h4>{item.title}</h4>
                  <p>{`Quantity ${item.quantity} · ${item.condition}`}</p>
                </div>
              </div>
              {item.description && (
                <p className="bookmark-card-description">{item.description}</p>
              )}
              <EntryLabelsDisplay entry={item} />
              <div className="cabinet-actions bookmark-card-actions">
                <EntryCardActions
                  entry={item}
                  onEdit={() => open({ kind: "edit", item })}
                  onTrash={() => open({ kind: "trash", item })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.isFetchNextPageError && (
        <p className="cabinet-error" role="alert">
          Could not load more items.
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
        <PhysicalItemEditor
          item={dialog.kind === "edit" ? dialog.item : undefined}
          pending={mutation.isPending}
          error={error}
          onChange={() => {
            if (mutation.isError) mutation.reset();
          }}
          onClose={() => open()}
          onSave={(fields) =>
            mutation.mutate({
              kind: "save",
              item: dialog.kind === "edit" ? dialog.item : undefined,
              fields,
            })
          }
        />
      )}
      {dialog?.kind === "trash" && (
        <ConfirmCabinetAction
          title={`Move ${dialog.item.title} to Trash?`}
          description="You can restore this item to its shelf from Trash."
          label="Move to Trash"
          pending={mutation.isPending}
          error={error?.message}
          onClose={() => open()}
          onConfirm={() =>
            mutation.mutate({ kind: "trash", item: dialog.item })
          }
        />
      )}
    </ShelfInventoryGroup>
  );
}
