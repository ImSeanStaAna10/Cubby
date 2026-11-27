import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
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
      className="cabinet-panel cabinet-collection-panel"
      aria-labelledby="cabinet-heading"
    >
      <div className="cabinet-section-header">
        <h2 id="cabinet-heading">Your cabinets</h2>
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
      <div className="cabinet-gallery-wall">
        <CabinetCollection
          kind="active"
          empty={
            <div className="cabinet-gallery-empty">
              <div className="cabinet-empty-plot" aria-hidden="true">
                <span>
                  <Plus size={28} />
                </span>
              </div>
              <div>
                <strong>No cabinets yet</strong>
                <p>Create a cabinet to fill this spot.</p>
              </div>
            </div>
          }
        >
          {(items) => (
            <ul className="cabinet-grid">
              {items.map((cabinet) => (
                <li key={cabinet.id}>
                  <Link className="cabinet-card" to={`/cabinets/${cabinet.id}`}>
                    <div className="cabinet-display-slot">
                      <CabinetArtwork
                        color={cabinet.color}
                        icon={cabinet.icon}
                        finish={cabinet.finish}
                        stickers={cabinet.stickers}
                      />
                    </div>
                    <span className="cabinet-card-name">{cabinet.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CabinetCollection>
      </div>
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
