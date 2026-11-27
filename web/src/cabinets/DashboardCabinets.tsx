import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCollection } from "./CabinetCollection";
import { CabinetEditor } from "./CabinetDialog";
import { cabinetErrorMessage } from "./cabinets-api";
import { useCabinetAccess } from "./use-cabinets";
import "./cabinets.css";

export function DashboardCabinets() {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const queryClient = useQueryClient();
  const { client, listKey } = useCabinetAccess();
  const create = useMutation({
    mutationFn: client.create,
    onSuccess: async (cabinet) => {
      await queryClient.invalidateQueries({ queryKey: [...listKey, "active"] });
      setEditing(false);
      setNotice(`${cabinet.name} was created.`);
    },
  });

  return (
    <section
      className="content-panel cabinet-panel cabinet-collection-panel"
      aria-labelledby="cabinet-heading"
    >
      <div className="cabinet-section-header">
        <div className="panel-heading">
          <span
            className="section-icon cabinet-section-icon"
            aria-hidden="true"
          >
            <Archive size={22} />
          </span>
          <h2 id="cabinet-heading">Your cabinets</h2>
        </div>
        <div className="cabinet-actions">
          <Link className="cabinet-button" to="/trash">
            <Trash2 size={17} aria-hidden="true" /> Trash
          </Link>
          <button
            className="cabinet-button cabinet-button-primary"
            type="button"
            onClick={() => {
              create.reset();
              setNotice("");
              setEditing(true);
            }}
          >
            <Plus size={18} aria-hidden="true" /> Create cabinet
          </button>
        </div>
      </div>
      {notice && (
        <p className="cabinet-notice" role="status">
          {notice}
        </p>
      )}
      <CabinetCollection
        kind="active"
        empty={
          <div className="cabinet-empty">
            <CabinetArtwork color="#eb843d" icon="archive" />
            <div>
              <strong>No cabinets yet</strong>
              <p>Give your shelves a home by creating your first cabinet.</p>
            </div>
          </div>
        }
      >
        {(items) => (
          <ul className="cabinet-grid">
            {items.map((cabinet) => (
              <li key={cabinet.id}>
                <Link className="cabinet-card" to={`/cabinets/${cabinet.id}`}>
                  <CabinetArtwork
                    color={cabinet.color}
                    icon={cabinet.icon}
                    finish={cabinet.finish}
                    stickers={cabinet.stickers}
                  />
                  <span className="cabinet-card-name">
                    {cabinet.name}
                    <ArrowUpRight size={19} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CabinetCollection>
      {editing && (
        <CabinetEditor
          onSave={create.mutate}
          onClose={() => setEditing(false)}
          pending={create.isPending}
          error={
            create.isError
              ? cabinetErrorMessage(
                  create.error,
                  "Could not create this cabinet. Try again.",
                )
              : undefined
          }
        />
      )}
    </section>
  );
}
