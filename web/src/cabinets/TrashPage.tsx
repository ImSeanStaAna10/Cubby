import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { TrashedEntries } from "../entries/TrashedEntries";
import {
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
} from "../entries/use-entries";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCollection } from "./CabinetCollection";
import { ConfirmCabinetAction } from "./CabinetDialog";
import { cabinetErrorMessage } from "./cabinets-api";
import type { Cabinet } from "./cabinets-api";
import { useCabinetAccess } from "./use-cabinets";
import "./cabinets.css";
import "./trash-undo.css";

type TrashCabinet = Pick<Cabinet, "id" | "name">;
type TrashAction = { cabinet: TrashCabinet; kind: "restore" | "delete" };

export function TrashPage() {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const arrivingCabinet = (state as { undoCabinet?: TrashCabinet } | null)
    ?.undoCabinet;
  const [undoCabinet, setUndoCabinet] = useState<TrashCabinet | null>(
    arrivingCabinet ?? null,
  );
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<TrashCabinet | null>(null);
  const { client, listKey, cabinetKey } = useCabinetAccess();
  const bookmarkAccess = useBookmarkAccess();
  const noteAccess = useNoteAccess();
  const movieAccess = useMovieAccess();
  const physicalItemAccess = usePhysicalItemAccess();
  const imageAccess = useImageAccess();
  const bookmarks = useBookmarkList({ trash: true });
  const notes = useNoteList({ trash: true });
  const movies = useMovieList({ trash: true });
  const physicalItems = usePhysicalItemList({ trash: true });
  const images = useImageList({ trash: true });
  const queryClient = useQueryClient();

  useEffect(() => {
    if (arrivingCabinet) {
      void navigate({ pathname, search, hash }, { replace: true, state: null });
    }
  }, [arrivingCabinet, hash, navigate, pathname, search]);

  const action = useMutation({
    mutationFn: ({ cabinet, kind }: TrashAction) =>
      kind === "restore"
        ? client.restore(cabinet.id)
        : client.removePermanently(cabinet.id),
    onError: (_, { kind }) => {
      if (kind === "delete")
        void queryClient.invalidateQueries({ queryKey: listKey });
    },
    onSuccess: async (_, { cabinet, kind }) => {
      void queryClient.invalidateQueries({ queryKey: cabinetKey(cabinet.id) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: listKey }),
        queryClient.invalidateQueries({ queryKey: bookmarkAccess.scopeKey }),
      ]);
      setConfirm(null);
      setUndoCabinet((current) =>
        current?.id === cabinet.id ? null : current,
      );
      setNotice(
        kind === "restore"
          ? `${cabinet.name} was restored to Dashboard.`
          : `${cabinet.name} was permanently deleted.`,
      );
    },
  });

  function begin(cabinet: TrashCabinet, kind: TrashAction["kind"]) {
    setNotice("");
    action.reset();
    if (kind === "delete") setConfirm(cabinet);
    else action.mutate({ cabinet, kind });
  }

  const error = action.isError
    ? cabinetErrorMessage(
        action.error,
        "Could not complete that change. Try again.",
      )
    : undefined;
  const undoPending =
    action.isPending &&
    action.variables?.kind === "restore" &&
    action.variables.cabinet.id === undoCabinet?.id;
  const noTrashedEntries = [
    bookmarks,
    notes,
    movies,
    physicalItems,
    images,
  ].every(
    (query) =>
      query.isSuccess &&
      query.data.pages.every(({ items }) => items.length === 0),
  );

  return (
    <div className="cabinet-page">
      <Link className="cabinet-back" to="/dashboard">
        <ArrowLeft size={18} aria-hidden="true" /> Your cabinets
      </Link>
      <PageHeader
        title="Trash"
        description="Restore or permanently delete cabinets and saved entries."
      />
      <div className="cabinet-trash-layout">
        <section
          className="content-panel cabinet-panel cabinet-recovery-panel"
          aria-labelledby="trash-heading"
        >
          <div className="panel-heading">
            <span
              className="section-icon cabinet-section-icon"
              aria-hidden="true"
            >
              <Trash2 size={22} />
            </span>
            <h2 id="trash-heading">Trashed cabinets</h2>
          </div>
          {undoCabinet && (
            <div className="cabinet-notice cabinet-trash-undo">
              <p id="trash-undo-status" role="status">
                {undoCabinet.name} moved to Trash.
              </p>
              <button
                className="cabinet-button"
                type="button"
                aria-describedby="trash-undo-status"
                disabled={action.isPending}
                onClick={() => begin(undoCabinet, "restore")}
              >
                <RotateCcw size={16} aria-hidden="true" />
                {undoPending ? "Undoing…" : "Undo"}
              </button>
            </div>
          )}
          {notice && (
            <p className="cabinet-notice" role="status">
              {notice}
            </p>
          )}
          {error && !confirm && (
            <p className="cabinet-error" role="alert">
              {error}
            </p>
          )}
          <CabinetCollection
            kind="trash"
            empty={
              <div className="cabinet-empty">
                <Trash2 size={26} aria-hidden="true" />
                <div>
                  <strong>
                    {noTrashedEntries
                      ? "Trash is empty"
                      : "No trashed cabinets"}
                  </strong>
                  <p>Cabinets you move to Trash will appear here.</p>
                </div>
              </div>
            }
          >
            {(items) => (
              <ul className="cabinet-trash-list">
                {items.map((cabinet) => (
                  <li className="cabinet-trash-row" key={cabinet.id}>
                    <CabinetArtwork
                      color={cabinet.color}
                      icon={cabinet.icon}
                      finish={cabinet.finish}
                      stickers={cabinet.stickers}
                    />
                    <div className="cabinet-trash-name">
                      <h3>{cabinet.name}</h3>
                      {cabinet.purgePending && (
                        <p>Deletion started. Retry permanent deletion.</p>
                      )}
                      {cabinet.trashedAt && (
                        <p>
                          Moved on{" "}
                          <time dateTime={cabinet.trashedAt}>
                            {new Date(cabinet.trashedAt).toLocaleDateString(
                              undefined,
                              { dateStyle: "medium" },
                            )}
                          </time>
                        </p>
                      )}
                    </div>
                    <div className="cabinet-actions">
                      <button
                        className="cabinet-button"
                        type="button"
                        aria-label={`Restore ${cabinet.name}`}
                        disabled={action.isPending || cabinet.purgePending}
                        onClick={() => begin(cabinet, "restore")}
                      >
                        <RotateCcw size={16} aria-hidden="true" />{" "}
                        {action.isPending &&
                        action.variables?.kind === "restore" &&
                        action.variables.cabinet.id === cabinet.id
                          ? "Restoring…"
                          : "Restore"}
                      </button>
                      <button
                        className="cabinet-button cabinet-button-danger"
                        type="button"
                        aria-label={`Delete ${cabinet.name} permanently`}
                        disabled={action.isPending}
                        onClick={() => begin(cabinet, "delete")}
                      >
                        <Trash2 size={16} aria-hidden="true" /> Delete
                        permanently
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CabinetCollection>
        </section>
        <div className="cabinet-trash-entries">
          <TrashedEntries
            type="bookmark"
            query={bookmarks}
            access={bookmarkAccess}
          />
          <TrashedEntries type="note" query={notes} access={noteAccess} />
          <TrashedEntries type="movie" query={movies} access={movieAccess} />
          <TrashedEntries
            type="physical_item"
            query={physicalItems}
            access={physicalItemAccess}
          />
          <TrashedEntries type="image" query={images} access={imageAccess} />
        </div>
      </div>
      {confirm && (
        <ConfirmCabinetAction
          title={`Delete ${confirm.name} permanently?`}
          description="This permanently deletes the cabinet, its shelves and their contents, and its framed photo."
          label="Delete permanently"
          danger
          pending={action.isPending}
          error={error}
          onClose={() => {
            setConfirm(null);
            action.reset();
          }}
          onConfirm={() => action.mutate({ cabinet: confirm, kind: "delete" })}
        />
      )}
    </div>
  );
}
