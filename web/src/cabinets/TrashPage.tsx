import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCollection } from "./CabinetCollection";
import { ConfirmCabinetAction } from "./CabinetDialog";
import { cabinetErrorMessage } from "./cabinets-api";
import type { Cabinet } from "./cabinets-api";
import { useCabinetAccess } from "./use-cabinets";
import "./cabinets.css";

type TrashAction = { cabinet: Cabinet; kind: "restore" | "delete" };

export function TrashPage() {
  const { state } = useLocation();
  const [notice, setNotice] = useState(
    state?.movedToTrash ? "Cabinet moved to Trash." : "",
  );
  const [confirm, setConfirm] = useState<Cabinet | null>(null);
  const { client, listKey, cabinetKey } = useCabinetAccess();
  const queryClient = useQueryClient();
  const action = useMutation({
    mutationFn: ({ cabinet, kind }: TrashAction) =>
      kind === "restore"
        ? client.restore(cabinet.id)
        : client.removePermanently(cabinet.id),
    onSuccess: async (_, { cabinet, kind }) => {
      void queryClient.invalidateQueries({ queryKey: cabinetKey(cabinet.id) });
      await queryClient.invalidateQueries({ queryKey: listKey });
      setConfirm(null);
      setNotice(
        kind === "restore"
          ? `${cabinet.name} was restored to Dashboard.`
          : `${cabinet.name} was permanently deleted.`,
      );
    },
  });

  function begin(cabinet: Cabinet, kind: TrashAction["kind"]) {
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

  return (
    <div className="cabinet-page">
      <Link className="cabinet-back" to="/dashboard">
        <ArrowLeft size={18} aria-hidden="true" /> Your cabinets
      </Link>
      <PageHeader
        title="Trash"
        description="Restore a cabinet with its shelves, or delete it permanently."
      />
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
                <strong>Trash is empty</strong>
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
                      disabled={action.isPending}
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
                      <Trash2 size={16} aria-hidden="true" /> Delete permanently
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CabinetCollection>
      </section>
      {confirm && (
        <ConfirmCabinetAction
          title={`Delete ${confirm.name} permanently?`}
          description="This permanently deletes the cabinet, its shelves, and its framed photo. You can’t undo this."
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
