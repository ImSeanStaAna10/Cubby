import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image as ImageIcon } from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { CabinetDialog, ConfirmCabinetAction } from "../cabinets/CabinetDialog";
import { EntryCardActions } from "./EntryCardActions";
import { EntryLabelsDisplay } from "./EntryOrganization";
import { ShelfInventoryGroup } from "./ShelfInventoryGroup";
import { ImageEntryEditor } from "./ImageEntryEditor";
import { entryError } from "./entries-api";
import type { ImageDraft, ImageEntry, ImageFields } from "./entries-api";
import {
  useEntryEmptyMessage,
  useShelfEntryDialog,
} from "./shelf-entry-context";
import {
  useEntryOrganization,
  useImageAccess,
  useImageList,
} from "./use-entries";
import "./shelf-bookmarks.css";
import "./shelf-images.css";

type Dialog =
  { kind: "add" } | { kind: "view" | "edit" | "trash"; item: ImageEntry };
type Change =
  | { kind: "add"; draft: ImageDraft }
  | { kind: "edit"; item: ImageEntry; fields: ImageFields }
  | { kind: "trash"; item: ImageEntry };

function ImageViewer({
  item,
  onClose,
}: {
  item: ImageEntry;
  onClose: () => void;
}) {
  const { client, scopeKey } = useImageAccess();
  const image = useQuery({
    queryKey: [...scopeKey, "image", "view", item.id],
    queryFn: ({ signal }) => client.view(item.id, signal),
    gcTime: 0,
    retry: false,
  });
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const failed =
    image.isError || Boolean(image.data && brokenUrl === image.data);

  return (
    <CabinetDialog title={item.title} pending={false} onClose={onClose}>
      {image.isPending && <p role="status">Opening image…</p>}
      {failed && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {entryError(image.error, "Could not open the image.").message}
          </p>
          <button
            type="button"
            className="cabinet-button"
            disabled={image.isFetching}
            onClick={() => {
              setBrokenUrl(undefined);
              void image.refetch();
            }}
          >
            Try again
          </button>
        </div>
      )}
      {image.data && !failed && (
        <figure className="entry-image-frame">
          <img
            src={image.data}
            alt={item.title}
            width={item.width}
            height={item.height}
            onError={() => setBrokenUrl(image.data)}
          />
          <figcaption>
            {item.width} × {item.height} px
          </figcaption>
        </figure>
      )}
      {item.description && (
        <p className="bookmark-card-description">{item.description}</p>
      )}
      <EntryLabelsDisplay entry={item} />
    </CabinetDialog>
  );
}

export function ShelfImages({ shelfId }: { shelfId: string }) {
  const id = useId();
  const empty = useEntryEmptyMessage(
    "No images yet",
    "No images match these filters",
  );
  const {
    client,
    shelfKey,
    shelfObjectsKey,
    trashKey,
    searchKey,
    analyticsKey,
  } = useImageAccess();
  const { labelsKey } = useEntryOrganization();
  const list = useImageList({ shelfId });
  const cache = useQueryClient();
  const { dialog, setDialog, focusAdd } = useShelfEntryDialog<
    Dialog | undefined
  >("image", undefined);
  const [notice, setNotice] = useState<{ message: string; moved?: boolean }>();
  const mutation = useMutation({
    mutationFn: async (change: Change) => {
      if (change.kind === "add") await client.create(shelfId, change.draft);
      else if (change.kind === "edit")
        await client.update(change.item.id, change.fields);
      else await client.trash(change.item.id);
    },
    onSuccess: async (_, change) => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: searchKey }),
        cache.invalidateQueries({ queryKey: analyticsKey }),
        cache.invalidateQueries({ queryKey: shelfObjectsKey(shelfId) }),
        cache.invalidateQueries({ queryKey: shelfKey(shelfId) }),
        cache.invalidateQueries({
          queryKey: change.kind === "trash" ? trashKey : labelsKey,
          exact: true,
        }),
      ]);
      if (change.kind === "trash") {
        setNotice({
          message: `${change.item.title} moved to Trash.`,
          moved: true,
        });
      } else {
        setNotice({
          message: change.kind === "add" ? "Image saved." : "Image updated.",
        });
      }
      setDialog(undefined);
      if (change.kind === "trash") focusAdd?.();
    },
  });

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
      type="image"
      title="Images"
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
          Loading images…
        </p>
      )}
      {list.isError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {entryError(list.error, "Could not load images.").message}
          </p>
          <button
            type="button"
            className="cabinet-button"
            disabled={list.isFetching}
            onClick={() =>
              void (list.isFetchNextPageError
                ? list.fetchNextPage()
                : list.refetch())
            }
          >
            Try again
          </button>
        </div>
      )}
      {list.isSuccess && !items.length && (
        <p className="cabinet-empty bookmark-empty">
          <ImageIcon size={20} aria-hidden="true" /> {empty}
        </p>
      )}
      {items.length > 0 && (
        <ul className="shelf-bookmarks-list" aria-label="Images">
          {items.map((item) => (
            <li
              className="bookmark-card"
              key={item.id}
              data-entry-id={item.id}
              tabIndex={-1}
            >
              <div className="bookmark-card-heading">
                <span className="bookmark-card-badge" aria-hidden="true">
                  <ImageIcon size={19} />
                </span>
                <div>
                  <h4>{item.title}</h4>
                  <p>
                    {item.width} × {item.height} px
                  </p>
                </div>
              </div>
              {item.description && (
                <p className="bookmark-card-description">{item.description}</p>
              )}
              <EntryLabelsDisplay entry={item} />
              <div className="cabinet-actions bookmark-card-actions">
                <button
                  type="button"
                  className="cabinet-button"
                  aria-label={`View image ${item.title}`}
                  onClick={() => open({ kind: "view", item })}
                >
                  View image
                </button>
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
      {list.hasNextPage && !list.isFetchNextPageError && (
        <button
          type="button"
          className="cabinet-button bookmark-load-more"
          disabled={list.isFetching}
          onClick={() => void list.fetchNextPage()}
        >
          {list.isFetchingNextPage ? "Loading more…" : "Load more"}
        </button>
      )}
      {dialog?.kind === "view" && (
        <ImageViewer item={dialog.item} onClose={() => open()} />
      )}
      {(dialog?.kind === "add" || dialog?.kind === "edit") && (
        <ImageEntryEditor
          item={dialog.kind === "edit" ? dialog.item : undefined}
          pending={mutation.isPending}
          error={error}
          analyze={client.analyze}
          onChange={() => {
            if (mutation.isError) mutation.reset();
          }}
          onClose={() => open()}
          onCreate={(draft) => mutation.mutate({ kind: "add", draft })}
          onUpdate={(fields) => {
            if (dialog.kind === "edit")
              mutation.mutate({ kind: "edit", item: dialog.item, fields });
          }}
        />
      )}
      {dialog?.kind === "trash" && (
        <ConfirmCabinetAction
          title={`Move ${dialog.item.title} to Trash?`}
          description="You can restore this image to its shelf from Trash."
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
