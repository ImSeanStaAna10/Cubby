import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  DoorClosed,
  DoorOpen,
  Ellipsis,
  ExternalLink,
  Info,
  Layers,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ScenicHeader } from "../components/ScenicHeader";
import { useBookmarkAccess } from "../entries/use-entries";
import type { Entry } from "../entries/entries-api";
import { useMediaQuery } from "../use-media-query";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCompanions } from "./CabinetCompanions";
import { CabinetCustomize } from "./CabinetCustomize";
import {
  CabinetEditor,
  CabinetPhotoEditor,
  ConfirmCabinetAction,
  ShelfEditor,
} from "./CabinetDialog";
import { cabinetErrorMessage, cabinetErrorStatus } from "./cabinets-api";
import type {
  CabinetFields,
  CabinetPage as CabinetListPage,
  Shelf,
} from "./cabinets-api";
import { ShelfPreview } from "./ShelfPreview";
import { ShelfInventoryIndex } from "./ShelfInventoryIndex";
import { readShelfLink } from "./shelf-link";
import { useCabinetDetails } from "./use-cabinets";
import "./cabinets.css";
import "./cabinet-detail.css";

type CabinetAction =
  { kind: "edit"; fields: CabinetFields } | { kind: "trash"; name: string };
type ShelfAction =
  | { kind: "add"; name: string }
  | { kind: "rename"; id: string; name: string }
  | { kind: "delete"; id: string }
  | { kind: "reorder"; ids: string[] };
type ShelfDialog =
  { kind: "add" } | { kind: "rename" | "delete"; shelf: Shelf };

export function CabinetPage() {
  const { cabinetId } = useParams();
  const { key, search } = useLocation();
  if (!cabinetId) return null;
  const params = new URLSearchParams(search);
  const shelfId = params.get("shelf");
  const id = params.get("entry");
  const type = params.get("type");
  const entry: ShelfSelection["entry"] =
    id &&
    (type === "bookmark" ||
      type === "note" ||
      type === "movie" ||
      type === "physical_item" ||
      type === "image")
      ? { id, type }
      : undefined;
  return (
    <CabinetDetails
      key={shelfId ? `${cabinetId}:${key}` : cabinetId}
      id={cabinetId}
      initialPreview={shelfId ? { shelfId, entry } : null}
    />
  );
}

type ShelfSelection = { shelfId: string; entry?: Pick<Entry, "id" | "type"> };

function CabinetDetails({
  id,
  initialPreview,
}: {
  id: string;
  initialPreview: ShelfSelection | null;
}) {
  const [isOpen, setIsOpen] = useState(Boolean(initialPreview));
  const interiorId = useId();
  const details = useCabinetDetails(id, isOpen);
  const { cabinet, client, detailKey, listKey, photo, photoKey } = details;
  const { scopeKey: entryScope, searchKey, analyticsKey } = useBookmarkAccess();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { state: roomState } = useLocation();
  const compact = useMediaQuery("(width < 48rem)");
  const shelvesPerView = compact ? 1 : 3;
  const [dialog, setDialog] = useState<"edit" | "trash" | "photo" | null>(null);
  const [preview, setPreview] = useState<ShelfSelection | null>(initialPreview);
  const [shelfPosition, setShelfPosition] = useState<number | null>(null);
  const [inventorySearch, setInventorySearch] = useState("");
  const shelfTrigger = useRef<HTMLButtonElement>(null);
  const doors = useRef<HTMLButtonElement>(null);
  const inventoryIndex = useRef<HTMLElement>(null);
  const [notice, setNotice] = useState("");
  const action = useMutation({
    mutationFn: async (change: CabinetAction) => {
      if (change.kind === "trash") {
        await client.trash(id);
        return;
      }
      return client.update(id, change.fields);
    },
    onSuccess: async (updated, change) => {
      setDialog(null);
      const activeListKey = [...listKey, "active"];
      await queryClient.cancelQueries({ queryKey: activeListKey, exact: true });
      queryClient.setQueryData<InfiniteData<CabinetListPage>>(
        activeListKey,
        (cached) => {
          if (!cached) return cached;
          return {
            ...cached,
            pages: cached.pages.map((page) => ({
              ...page,
              items: updated
                ? page.items.map((cabinet) =>
                    cabinet.id === id ? updated : cabinet,
                  )
                : page.items.filter((cabinet) => cabinet.id !== id),
            })),
          };
        },
        { updatedAt: queryClient.getQueryState(activeListKey)?.dataUpdatedAt },
      );
      if (updated) {
        void queryClient.invalidateQueries({ queryKey: searchKey });
        void queryClient.invalidateQueries({ queryKey: analyticsKey });
        await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
        queryClient.setQueryData<typeof updated>(detailKey, (cached) =>
          cached ? updated : undefined,
        );
        setNotice("Cabinet updated.");
      } else if (change.kind === "trash") {
        void queryClient.invalidateQueries({ queryKey: listKey });
        queryClient.removeQueries({ queryKey: detailKey });
        void queryClient.invalidateQueries({
          queryKey: entryScope,
          refetchType: "none",
        });
        void navigate("/trash", {
          state: { undoCabinet: { id, name: change.name } },
        });
      }
    },
  });
  const photoAction = useMutation({
    mutationFn: (file: File | null) => client.savePhoto(id, file),
    onSuccess: async (result, file) => {
      await queryClient.cancelQueries({ queryKey: photoKey });
      const cached = queryClient.setQueryData<typeof result>(
        photoKey,
        (current) => (current ? result : undefined),
      );
      if (!cached) void queryClient.invalidateQueries({ queryKey: photoKey });
      setDialog(null);
      setNotice(file ? "Cabinet photo saved." : "Cabinet photo removed.");
    },
  });

  function openDialog(kind: "edit" | "trash" | "photo") {
    action.reset();
    photoAction.reset();
    setNotice("");
    setDialog(kind);
  }

  const item = cabinet.data;
  const photoUrl = photo.data?.photoUrl ?? null;
  const shelves = details.shelves.data;
  const selectedShelfIndex =
    shelves?.findIndex(({ id }) => id === preview?.shelfId) ?? -1;
  const previewShelf = shelves?.[selectedShelfIndex];
  const lastShelfPage = Math.max(
    0,
    Math.ceil((shelves?.length ?? 0) / shelvesPerView) - 1,
  );
  const visiblePage = Math.min(
    Math.floor(
      (shelfPosition ?? Math.max(0, selectedShelfIndex)) / shelvesPerView,
    ),
    lastShelfPage,
  );
  const shelfStart = visiblePage * shelvesPerView;
  const visibleShelves = shelves?.slice(
    shelfStart,
    shelfStart + shelvesPerView,
  );

  useLayoutEffect(() => {
    if (previewShelf || !isOpen) return;
    if (shelfTrigger.current) {
      const trigger = shelfTrigger.current;
      const indexId = trigger.dataset.inventoryShelf;
      const replacement = indexId
        ? inventoryIndex.current?.querySelector<HTMLButtonElement>(
            `[data-inventory-shelf="${CSS.escape(indexId)}"]`,
          )
        : null;
      [trigger, replacement, doors.current]
        .find((target) => target?.isConnected && target.getClientRects().length)
        ?.focus();
    }
    shelfTrigger.current = null;
  }, [previewShelf, isOpen]);

  function selectShelf(shelfId: string, trigger: HTMLButtonElement) {
    shelfTrigger.current = trigger;
    if (preview?.shelfId === shelfId && !preview.entry) setPreview(null);
    else showShelf(shelfId);
  }

  function showShelf(shelfId: string, entry?: ShelfSelection["entry"]) {
    const index = shelves?.findIndex((shelf) => shelf.id === shelfId) ?? -1;
    if (index < 0) return;
    setShelfPosition(index);
    setPreview({ shelfId, entry: entry && { id: entry.id, type: entry.type } });
  }

  function toggleCabinet() {
    if (isOpen) {
      shelfTrigger.current = null;
      setPreview(null);
      setInventorySearch("");
    }
    setIsOpen(!isOpen);
  }
  const status = cabinetErrorStatus(cabinet.error);
  const missing = status === 404 || status === 400;
  const showCabinet = item && !missing && status !== 401 && status !== 403;
  const screenName = missing
    ? "Cabinet unavailable"
    : showCabinet
      ? item.name
      : "Cabinet";
  useEffect(() => {
    document.title = `${screenName} · Cubby`;
  }, [screenName]);
  const modal = {
    pending: action.isPending,
    onClose: () => setDialog(null),
    error: action.isError
      ? cabinetErrorMessage(
          action.error,
          "Could not save that change. Try again.",
        )
      : undefined,
  };

  return (
    <div className="workshop-page cabinet-detail">
      <ScenicHeader className="workshop-banner cabinet-detail-header">
        <Link className="cabinet-back" to="/dashboard" state={roomState}>
          <ArrowLeft size={18} aria-hidden="true" /> Your cabinets
        </Link>
        <div className="cabinet-detail-heading">
          <div className="page-header cabinet-detail-title">
            <h1>{screenName}</h1>
            <p>
              {missing
                ? "This cabinet may have moved to Trash."
                : isOpen
                  ? "Choose a shelf to see what’s inside."
                  : "Open the doors to browse your shelves."}
            </p>
          </div>
          {showCabinet && (
            <div
              className="cabinet-detail-tools"
              role="group"
              aria-label="Cabinet actions"
            >
              <CabinetCustomize
                hasPhoto={!!photoUrl}
                onEdit={() => openDialog("edit")}
                onPhoto={() => openDialog("photo")}
              />
              <button
                className="cabinet-button cabinet-move-to-trash"
                type="button"
                onClick={() => openDialog("trash")}
              >
                <Trash2 size={17} aria-hidden="true" /> Move to Trash
              </button>
            </div>
          )}
        </div>
      </ScenicHeader>
      {cabinet.isPending && (
        <>
          <p className="sr-only" role="status">
            Loading cabinet…
          </p>
          <div className="cabinet-stage-placeholder" aria-hidden="true">
            <span />
          </div>
        </>
      )}
      {cabinet.isError && !missing && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {cabinetErrorMessage(cabinet.error, "Could not load this cabinet.")}
          </p>
          <button
            type="button"
            className="cabinet-button"
            disabled={cabinet.isFetching}
            onClick={() => void cabinet.refetch()}
          >
            Try again
          </button>
        </div>
      )}
      {missing && (
        <Link className="cabinet-button cabinet-more" to="/trash">
          <Trash2 size={17} aria-hidden="true" /> Open Trash
        </Link>
      )}
      {showCabinet && (
        <>
          <div className="cabinet-stage-layout">
            <div className="cabinet-workbench">
              <div className="cabinet-stage">
                <button
                  type="button"
                  ref={doors}
                  className="cabinet-stage-toggle"
                  aria-expanded={isOpen}
                  aria-controls={interiorId}
                  onClick={toggleCabinet}
                >
                  <span className="cabinet-stage-label">
                    {isOpen ? (
                      <DoorClosed size={18} aria-hidden="true" />
                    ) : (
                      <DoorOpen size={18} aria-hidden="true" />
                    )}
                    {isOpen ? "Close cabinet" : "Open cabinet"}
                  </span>
                </button>
                <CabinetArtwork
                  color={item.color}
                  icon={item.icon}
                  finish={item.finish}
                  stickers={item.stickers}
                  photoUrl={photoUrl}
                  variant="showcase"
                  open={isOpen}
                  shelves={visibleShelves?.map(({ id, name }) => ({
                    id,
                    name: readShelfLink(name)?.title ?? name,
                  }))}
                  selectedShelfIndex={selectedShelfIndex - shelfStart}
                  selectedEntryId={preview?.entry?.id}
                  onShelfSelect={(index, trigger) => {
                    const shelf = visibleShelves?.[index];
                    if (shelf) selectShelf(shelf.id, trigger);
                  }}
                  onEntrySelect={(entry, trigger) => {
                    shelfTrigger.current = trigger;
                    showShelf(entry.shelfId, entry);
                  }}
                />
                <div className="cabinet-stage-sill">
                  <CabinetCompanions />
                </div>
              </div>
              {isOpen && visibleShelves && lastShelfPage > 0 && (
                <nav className="wardrobe-pager" aria-label="Wardrobe shelves">
                  <button
                    className="cabinet-icon-button"
                    type="button"
                    aria-label="Previous compartments"
                    disabled={visiblePage === 0}
                    onClick={() =>
                      setShelfPosition(shelfStart - shelvesPerView)
                    }
                  >
                    <ChevronLeft size={17} aria-hidden="true" />
                  </button>
                  {compact && shelves ? (
                    <select
                      className="compact-select wardrobe-page-select"
                      aria-label="Show compartment"
                      value={shelfStart}
                      onChange={(event) =>
                        setShelfPosition(Number(event.target.value))
                      }
                    >
                      {shelves.map((shelf, index) => (
                        <option key={shelf.id} value={index}>
                          {index + 1} / {shelves.length} ·{" "}
                          {readShelfLink(shelf.name)?.title ?? shelf.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span aria-live="polite">
                      Shelves {shelfStart + 1}–
                      {shelfStart + visibleShelves.length} of {shelves?.length}
                    </span>
                  )}
                  <button
                    className="cabinet-icon-button"
                    type="button"
                    aria-label="Next compartments"
                    disabled={visiblePage === lastShelfPage}
                    onClick={() =>
                      setShelfPosition(shelfStart + shelvesPerView)
                    }
                  >
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </nav>
              )}
              {photo.isError && (
                <div className="cabinet-photo-error">
                  <p className="cabinet-error" role="alert">
                    {cabinetErrorMessage(
                      photo.error,
                      "Could not load the framed photo.",
                    )}
                  </p>
                  <button
                    className="cabinet-button"
                    type="button"
                    disabled={photo.isFetching}
                    onClick={() => void photo.refetch()}
                  >
                    Retry photo
                  </button>
                </div>
              )}
              <div
                id={interiorId}
                className="cabinet-interior-region"
                hidden={!isOpen}
              >
                {isOpen && (
                  <ShelfSection
                    id={id}
                    details={details}
                    selectedShelfId={previewShelf?.id}
                    onPreview={selectShelf}
                  />
                )}
              </div>
            </div>
            {previewShelf && isOpen ? (
              <ShelfPreview
                cabinetId={id}
                shelfId={previewShelf.id}
                name={previewShelf.name}
                shelves={shelves ?? []}
                entry={preview?.entry}
                onShelfChange={(shelfId) => showShelf(shelfId)}
                onClose={() => setPreview(null)}
              />
            ) : (
              <ShelfInventoryIndex
                isOpen={isOpen}
                shelves={details.shelves}
                onOpen={() => {
                  toggleCabinet();
                  inventoryIndex.current
                    ?.querySelector("h2")
                    ?.focus({ preventScroll: true });
                }}
                onSelect={selectShelf}
                search={inventorySearch}
                onSearch={setInventorySearch}
                indexRef={inventoryIndex}
              />
            )}
          </div>
          {notice && (
            <p className="cabinet-notice" role="status">
              {notice}
            </p>
          )}
          {dialog === "edit" && (
            <CabinetEditor
              cabinet={item}
              photoUrl={photoUrl}
              {...modal}
              onSave={(fields) => action.mutate({ kind: "edit", fields })}
            />
          )}
          {dialog === "photo" && (
            <CabinetPhotoEditor
              photoUrl={photoUrl}
              pending={photoAction.isPending}
              error={
                photoAction.isError
                  ? cabinetErrorMessage(
                      photoAction.error,
                      "Could not save the cabinet photo. Try again.",
                    )
                  : undefined
              }
              onClose={() => setDialog(null)}
              onSave={photoAction.mutate}
            />
          )}
          {dialog === "trash" && (
            <ConfirmCabinetAction
              {...modal}
              title={`Move ${item.name} to Trash?`}
              description="Its shelves and saved entries move with it. You can restore the cabinet from Trash."
              label="Move to Trash"
              onConfirm={() =>
                action.mutate({ kind: "trash", name: item.name })
              }
            />
          )}
        </>
      )}
    </div>
  );
}

function ShelfSection({
  id,
  details,
  selectedShelfId,
  onPreview,
}: {
  id: string;
  details: ReturnType<typeof useCabinetDetails>;
  selectedShelfId?: string;
  onPreview: (shelfId: string, trigger: HTMLButtonElement) => void;
}) {
  const { shelves, shelvesKey, client } = details;
  const { searchKey, analyticsKey } = useBookmarkAccess();
  const queryClient = useQueryClient();
  const compact = useMediaQuery("(width < 48rem)");
  const listId = useId();
  const [openOptions, setOpenOptions] = useState<string>();
  const [dialog, setDialog] = useState<ShelfDialog | null>(null);
  const [notice, setNotice] = useState("");
  const mutation = useMutation({
    mutationFn: async (change: ShelfAction) => {
      switch (change.kind) {
        case "add":
          return client.createShelf(id, change.name);
        case "rename":
          return client.renameShelf(change.id, change.name);
        case "delete":
          return client.deleteShelf(change.id);
        case "reorder":
          return client.reorder(id, change.ids);
      }
    },
    onSuccess: async (updated, { kind }) => {
      if (updated) {
        await queryClient.cancelQueries({ queryKey: shelvesKey });
        queryClient.setQueryData<Shelf[]>(shelvesKey, (cached) =>
          cached ? updated : undefined,
        );
      } else await queryClient.invalidateQueries({ queryKey: shelvesKey });
      if (kind === "rename" || kind === "delete")
        void queryClient.invalidateQueries({ queryKey: searchKey });
      if (kind !== "reorder")
        void queryClient.invalidateQueries({ queryKey: analyticsKey });
      setDialog(null);
      setNotice(
        {
          add: "Shelf added.",
          rename: "Shelf renamed.",
          delete: "Shelf deleted.",
          reorder: "Shelf order saved.",
        }[kind],
      );
    },
    onError: (error) => {
      if (cabinetErrorStatus(error) === 409)
        void queryClient.invalidateQueries({ queryKey: shelvesKey });
    },
  });

  function openDialog(next: ShelfDialog) {
    mutation.reset();
    setNotice("");
    setDialog(next);
  }

  const list = shelves.data ?? [];
  function moveShelf(index: number, direction: number) {
    const item = list[index];
    const neighbor = list[index + direction];
    if (mutation.isPending || !item || !neighbor) return;
    setNotice("");
    const ids = list.map(({ id }) => id);
    ids[index] = neighbor.id;
    ids[index + direction] = item.id;
    mutation.mutate({ kind: "reorder", ids });
  }

  const error = mutation.isError
    ? cabinetErrorMessage(
        mutation.error,
        "Could not save that shelf change. Try again.",
      )
    : undefined;
  const modal = {
    pending: mutation.isPending,
    error,
    onClose: () => {
      setDialog(null);
      mutation.reset();
    },
  };

  return (
    <section
      className="cabinet-panel cabinet-interior-panel"
      aria-labelledby="shelves-heading"
      aria-busy={shelves.isFetching || undefined}
    >
      <div className="cabinet-section-header">
        <div className="panel-heading">
          <span
            className="section-icon cabinet-section-icon"
            aria-hidden="true"
          >
            <Layers size={22} />
          </span>
          <h2 id="shelves-heading">Shelves</h2>
          {!shelves.isPending && !shelves.isError && (
            <span className="cabinet-shelf-count">
              {list.length}
              <span className="sr-only">
                {list.length === 1 ? " shelf" : " shelves"}
              </span>
            </span>
          )}
        </div>
        <button
          className="cabinet-button cabinet-button-primary"
          type="button"
          onClick={() => openDialog({ kind: "add" })}
          disabled={mutation.isPending}
        >
          <Plus size={18} aria-hidden="true" /> Add shelf
        </button>
      </div>
      {notice && (
        <p className="cabinet-notice" role="status">
          {notice}
        </p>
      )}
      {error && !dialog && (
        <p className="cabinet-error" role="alert">
          {error}
        </p>
      )}
      {shelves.isPending && (
        <>
          <p className="sr-only" role="status">
            Loading shelves…
          </p>
          <div className="row-placeholders" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </>
      )}
      {shelves.isError && (
        <div className="cabinet-list-state">
          <p className="cabinet-error" role="alert">
            {cabinetErrorMessage(shelves.error, "Could not load shelves.")}
          </p>
          <button
            type="button"
            className="cabinet-button"
            disabled={shelves.isFetching}
            onClick={() => void shelves.refetch()}
          >
            Try again
          </button>
        </div>
      )}
      {!shelves.isPending && !shelves.isError && list.length === 0 && (
        <div className="cabinet-empty">
          <Layers size={26} aria-hidden="true" />
          <div>
            <strong>No shelves yet</strong>
            <p>Add a shelf to start organizing this cabinet.</p>
          </div>
        </div>
      )}
      {list.length > 0 && (
        <ul className="cabinet-shelves" aria-label="Shelves in order">
          {list.map((shelf, index) => (
            <li className="cabinet-shelf" key={shelf.id}>
              <ShelfName
                shelf={shelf}
                selected={selectedShelfId === shelf.id}
                onPreview={(trigger) => onPreview(shelf.id, trigger)}
              />
              {compact && (
                <button
                  className="cabinet-icon-button cabinet-shelf-options"
                  type="button"
                  aria-label={`Shelf options for ${shelf.name}`}
                  aria-expanded={openOptions === shelf.id}
                  aria-controls={`${listId}-${shelf.id}`}
                  onClick={() =>
                    setOpenOptions(
                      openOptions === shelf.id ? undefined : shelf.id,
                    )
                  }
                >
                  <Ellipsis size={20} aria-hidden="true" />
                </button>
              )}
              <div
                className="cabinet-actions cabinet-shelf-actions"
                id={`${listId}-${shelf.id}`}
                hidden={compact && openOptions !== shelf.id}
              >
                <button
                  className="cabinet-icon-button"
                  type="button"
                  aria-label={`Move ${shelf.name} up`}
                  aria-disabled={index === 0 || mutation.isPending}
                  onClick={() => moveShelf(index, -1)}
                >
                  <ArrowUp size={17} aria-hidden="true" />
                </button>
                <button
                  className="cabinet-icon-button"
                  type="button"
                  aria-label={`Move ${shelf.name} down`}
                  aria-disabled={
                    index === list.length - 1 || mutation.isPending
                  }
                  onClick={() => moveShelf(index, 1)}
                >
                  <ArrowDown size={17} aria-hidden="true" />
                </button>
                <button
                  className="cabinet-icon-button"
                  type="button"
                  aria-label={`Rename ${shelf.name}`}
                  disabled={mutation.isPending}
                  onClick={() => openDialog({ kind: "rename", shelf })}
                >
                  <Pencil size={17} aria-hidden="true" />
                </button>
                <button
                  className="cabinet-icon-button"
                  type="button"
                  aria-label={`Delete ${shelf.name}`}
                  disabled={mutation.isPending}
                  onClick={() => openDialog({ kind: "delete", shelf })}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialog?.kind === "add" && (
        <ShelfEditor
          {...modal}
          onSave={(name) => mutation.mutate({ kind: "add", name })}
        />
      )}
      {dialog?.kind === "rename" && (
        <ShelfEditor
          {...modal}
          name={dialog.shelf.name}
          onSave={(name) =>
            mutation.mutate({ kind: "rename", id: dialog.shelf.id, name })
          }
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmCabinetAction
          {...modal}
          danger
          title={`Delete ${dialog.shelf.name}?`}
          description="This empty shelf will be removed from the cabinet."
          label="Delete shelf"
          onConfirm={() =>
            mutation.mutate({ kind: "delete", id: dialog.shelf.id })
          }
        />
      )}
    </section>
  );
}

function ShelfName({
  shelf,
  selected,
  onPreview,
}: {
  shelf: Shelf;
  selected: boolean;
  onPreview: (trigger: HTMLButtonElement) => void;
}) {
  const link = readShelfLink(shelf.name);
  if (!link) {
    return (
      <button
        type="button"
        className="cabinet-shelf-name cabinet-shelf-peek"
        aria-label={`View shelf ${shelf.name}`}
        aria-pressed={selected}
        onClick={(event) => onPreview(event.currentTarget)}
      >
        <Layers size={19} aria-hidden="true" />
        <span>{shelf.name}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className="cabinet-shelf-shortcut">
      <Link2 size={19} aria-hidden="true" />
      <div className="cabinet-shelf-link-copy">
        <a
          className="cabinet-shelf-link"
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.title}
          aria-description="Opens in a new tab"
        >
          <span>{link.title}</span>
          <ExternalLink size={15} aria-hidden="true" />
        </a>
        <p>{link.hostname}</p>
      </div>
      <button
        type="button"
        className="cabinet-icon-button"
        aria-label={`Link details for ${link.title}`}
        aria-pressed={selected}
        onClick={(event) => onPreview(event.currentTarget)}
      >
        <Info size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
