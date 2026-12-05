import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, LayoutGrid, List, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEntryScope } from "../entries/use-entries";
import { compactControlsMedia, useMediaQuery } from "../use-media-query";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCollection } from "./CabinetCollection";
import { CabinetEditor } from "./CabinetDialog";
import { cabinetErrorMessage } from "./cabinets-api";
import { useCabinetAccess, useCabinetList } from "./use-cabinets";
import "./cabinets.css";

type RoomLocation = { cabinetPage: number; cabinetView: "room" | "list" };

export function DashboardCabinets() {
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const compact = useMediaQuery(compactControlsMedia);
  const navigate = useNavigate();
  const location = useLocation();
  const savedRoom = location.state as Partial<RoomLocation> | null;
  const pageIndex = savedRoom?.cabinetPage ?? 0;
  const view = savedRoom?.cabinetView ?? "room";
  const room: RoomLocation = { cabinetPage: pageIndex, cabinetView: view };
  function updateRoom(changes: Partial<RoomLocation>) {
    void navigate(location, { replace: true, state: { ...room, ...changes } });
  }
  const queryClient = useQueryClient();
  const { analyticsKey } = useEntryScope();
  const { client, listKey } = useCabinetAccess();
  const cabinets = useCabinetList("active");
  const hasCabinets = cabinets.data?.pages.some(
    ({ items }) => items.length > 0,
  );
  const create = useMutation({
    mutationFn: client.create,
    onSuccess: async (cabinet) => {
      void queryClient.invalidateQueries({ queryKey: analyticsKey });
      await queryClient.invalidateQueries({ queryKey: [...listKey, "active"] });
      if (pageIndex > 0) updateRoom({ cabinetPage: 0 });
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
      <div className="cabinet-gallery-toolbar">
        <h2 id="cabinet-heading">Your cabinets</h2>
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
        {hasCabinets && compact && (
          <label className="mobile-picker cabinet-view-picker">
            <span>Display</span>
            <select
              aria-label="Cabinet display"
              value={view}
              onChange={(event) =>
                updateRoom({
                  cabinetView: event.target.value === "list" ? "list" : "room",
                })
              }
            >
              <option value="room">Room view</option>
              <option value="list">List view</option>
            </select>
          </label>
        )}
        {hasCabinets && !compact && (
          <div
            className="cabinet-view-toggle"
            role="group"
            aria-label="Cabinet display"
          >
            <button
              type="button"
              aria-pressed={view === "room"}
              onClick={() => updateRoom({ cabinetView: "room" })}
            >
              <LayoutGrid size={16} aria-hidden="true" />
              <span>Room view</span>
            </button>
            <button
              type="button"
              aria-pressed={view === "list"}
              onClick={() => updateRoom({ cabinetView: "list" })}
            >
              <List size={16} aria-hidden="true" /> <span>List view</span>
            </button>
          </div>
        )}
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
          pagination={{
            index: pageIndex,
            onChange: (index) => updateRoom({ cabinetPage: index }),
          }}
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
                  <Link
                    className="cabinet-card"
                    to={`/cabinets/${cabinet.id}`}
                    state={room}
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
