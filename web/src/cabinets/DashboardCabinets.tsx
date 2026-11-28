import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, LayoutGrid, List, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCollection } from "./CabinetCollection";
import { CabinetEditor } from "./CabinetDialog";
import { cabinetErrorMessage } from "./cabinets-api";
import { useCabinetAccess, useCabinetList } from "./use-cabinets";
import "./cabinets.css";

export function DashboardCabinets() {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<"room" | "list">("room");
  const queryClient = useQueryClient();
  const { client, listKey } = useCabinetAccess();
  const cabinets = useCabinetList("active");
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
      id="your-cabinets"
      aria-labelledby="cabinet-heading"
      tabIndex={-1}
    >
      <div className="cabinet-section-header">
        <h2 id="cabinet-heading">Your cabinets</h2>
        <div className="cabinet-actions">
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
      <div className="cabinet-gallery-wall" data-view={view}>
        <CabinetCollection
          kind="active"
          query={cabinets}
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
            <>
              <div
                className="cabinet-view-toggle"
                role="group"
                aria-label="Cabinet display"
              >
                <button
                  type="button"
                  aria-pressed={view === "room"}
                  onClick={() => setView("room")}
                >
                  <LayoutGrid size={16} aria-hidden="true" />{" "}
                  <span>Room view</span>
                </button>
                <button
                  type="button"
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                >
                  <List size={16} aria-hidden="true" /> <span>List view</span>
                </button>
              </div>
              <ul className="cabinet-grid">
                {items.map((cabinet) => (
                  <li key={cabinet.id}>
                    <Link
                      className="cabinet-card"
                      to={`/cabinets/${cabinet.id}`}
                    >
                      <div className="cabinet-display-slot">
                        <CabinetArtwork
                          color={cabinet.color}
                          icon={cabinet.icon}
                          finish={cabinet.finish}
                          stickers={cabinet.stickers}
                        />
                      </div>
                      <span className="cabinet-card-name">
                        <span>{cabinet.name}</span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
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
