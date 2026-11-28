import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  DoorClosed,
  DoorOpen,
  ExternalLink,
  Info,
  Layers,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { useBookmarkAccess } from "../entries/use-entries";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCustomize } from "./CabinetCustomize";
import {
  CabinetEditor,
  CabinetPhotoEditor,
  ConfirmCabinetAction,
  ShelfEditor,
} from "./CabinetDialog";
import { cabinetErrorMessage, cabinetErrorStatus } from "./cabinets-api";
import type { CabinetFields, Shelf } from "./cabinets-api";
import { ShelfPreview } from "./ShelfPreview";
import { readShelfLink } from "./shelf-link";
import { useCabinetDetails } from "./use-cabinets";
import "./cabinets.css";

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
  return cabinetId ? <CabinetDetails key={cabinetId} id={cabinetId} /> : null;
}

function CabinetDetails({ id }: { id: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const interiorId = useId();
  const details = useCabinetDetails(id, isOpen);
  const { cabinet, client, detailKey, listKey, photo, photoKey } = details;
  const { scopeKey: entryScope } = useBookmarkAccess();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<"edit" | "trash" | "photo" | null>(null);
  const [previewShelfId, setPreviewShelfId] = useState<string | null>(null);
  const shelfTrigger = useRef<HTMLButtonElement>(null);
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
      void queryClient.invalidateQueries({ queryKey: listKey });
      if (updated) {
        await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
        queryClient.setQueryData<typeof updated>(detailKey, (cached) =>
          cached ? updated : undefined,
        );
        setNotice("Cabinet updated.");
      } else if (change.kind === "trash") {
        void queryClient.invalidateQueries({
          queryKey: detailKey,
          refetchType: "none",
        });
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
    shelves?.findIndex(({ id }) => id === previewShelfId) ?? -1;
  const previewShelf = shelves?.[selectedShelfIndex];

  useLayoutEffect(() => {
    if (previewShelf || !isOpen) return;
    shelfTrigger.current?.focus();
    shelfTrigger.current = null;
  }, [previewShelf, isOpen]);

  function selectShelf(shelfId: string, trigger: HTMLButtonElement) {
    shelfTrigger.current = trigger;
    setPreviewShelfId((selected) => (selected === shelfId ? null : shelfId));
  }

  function toggleCabinet() {
    if (isOpen) {
      shelfTrigger.current = null;
      setPreviewShelfId(null);
    }
    setIsOpen(!isOpen);
  }
  const status = cabinetErrorStatus(cabinet.error);
  const missing = status === 404 || status === 400;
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
    <div className="cabinet-page">
      <Link className="cabinet-back" to="/dashboard">
        <ArrowLeft size={18} aria-hidden="true" /> Your cabinets
      </Link>
      <PageHeader
        title={missing ? "Cabinet unavailable" : (item?.name ?? "Cabinet")}
        description={
          missing
            ? "This cabinet may have moved to Trash."
            : "Open the doors to arrange your shelves, or give your cabinet a new look."
        }
      />
      {cabinet.isPending && (
        <p className="cabinet-list-state" role="status">
          Loading cabinet…
        </p>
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
      {item && !missing && (
        <>
          <div className="cabinet-detail-banner content-panel">
            <div className="cabinet-stage-layout">
              <div className="cabinet-workbench">
                <div className="cabinet-stage">
                  <button
                    type="button"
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
                    shelfNames={shelves
                      ?.slice(0, 3)
                      .map(({ name }) => readShelfLink(name)?.title ?? name)}
                    selectedShelfIndex={selectedShelfIndex}
                    onShelfSelect={(index, trigger) => {
                      const shelf = shelves?.[index];
                      if (shelf) selectShelf(shelf.id, trigger);
                    }}
                  />
                </div>
                <div className="cabinet-showcase-controls">
                  {isOpen && (
                    <div className="cabinet-showcase-caption">
                      <span className="cabinet-showcase-count">
                        <Layers size={17} aria-hidden="true" />
                        {shelves
                          ? `${shelves.length} ${shelves.length === 1 ? "shelf" : "shelves"}`
                          : "Cabinet interior"}
                      </span>
                      {shelves && shelves.length > 0 && (
                        <small>Choose a shelf label to peek inside.</small>
                      )}
                    </div>
                  )}
                  <div className="cabinet-actions">
                    <CabinetCustomize
                      hasPhoto={!!photoUrl}
                      onEdit={() => openDialog("edit")}
                      onPhoto={() => openDialog("photo")}
                    />
                    <button
                      className="cabinet-button"
                      type="button"
                      onClick={() => openDialog("trash")}
                    >
                      <Trash2 size={17} aria-hidden="true" /> Move to Trash
                    </button>
                  </div>
                </div>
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
              {previewShelf && isOpen && (
                <ShelfPreview
                  cabinetId={id}
                  key={previewShelf.id}
                  shelfId={previewShelf.id}
                  name={previewShelf.name}
                  onClose={() => setPreviewShelfId(null)}
                />
              )}
            </div>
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
  const queryClient = useQueryClient();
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
        <p className="cabinet-list-state" role="status">
          Loading shelves…
        </p>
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
              <div className="cabinet-actions cabinet-shelf-actions">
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
