import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  Bookmark,
  Film,
  Image,
  Layers,
  Package,
  RotateCcw,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import cubbyLogo from "../assets/cubby-logo.png";
import { PageHeader } from "../components/PageHeader";
import { ScenicHeader } from "../components/ScenicHeader";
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
import { withoutItem } from "../paged-list";
import type { PagedList } from "../paged-list";
import { compactControlsMedia, useMediaQuery } from "../use-media-query";
import { CabinetArtwork } from "./CabinetArtwork";
import { CabinetCollection } from "./CabinetCollection";
import { ConfirmCabinetAction } from "./CabinetDialog";
import { CabinetPager } from "./CabinetPager";
import { cabinetErrorMessage } from "./cabinets-api";
import type { Cabinet } from "./cabinets-api";
import { useCabinetAccess, useCabinetList } from "./use-cabinets";
import "./cabinets.css";
import "./trash.css";

type TrashCabinet = Pick<Cabinet, "id" | "name">;
type TrashAction = { cabinet: TrashCabinet; kind: "restore" | "delete" };

const trashFilters = [
  { value: "all", label: "All", Icon: Layers },
  { value: "cabinet", label: "Cabinets", Icon: Archive },
  { value: "bookmark", label: "Links", Icon: Bookmark },
  { value: "note", label: "Notes", Icon: StickyNote },
  { value: "movie", label: "Watchlist", Icon: Film },
  { value: "physical_item", label: "Items", Icon: Package },
  { value: "image", label: "Images", Icon: Image },
] as const;

type TrashFilter = (typeof trashFilters)[number]["value"];

export function TrashPage() {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const compact = useMediaQuery(compactControlsMedia);
  const arrivingCabinet = (state as { undoCabinet?: TrashCabinet } | null)
    ?.undoCabinet;
  const [undoCabinet, setUndoCabinet] = useState<TrashCabinet | null>(
    arrivingCabinet ?? null,
  );
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<TrashCabinet | null>(null);
  const [filter, setFilter] = useState<TrashFilter>("all");
  const [cabinetPage, setCabinetPage] = useState(0);
  const pagination = { index: cabinetPage, onChange: setCabinetPage };
  const cabinetHeading = useRef<HTMLHeadingElement>(null);
  const { client, listKey, cabinetKey } = useCabinetAccess();
  const bookmarkAccess = useBookmarkAccess();
  const noteAccess = useNoteAccess();
  const movieAccess = useMovieAccess();
  const physicalItemAccess = usePhysicalItemAccess();
  const imageAccess = useImageAccess();
  const cabinets = useCabinetList("trash");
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

  useEffect(() => {
    if (notice && document.activeElement === document.body) {
      cabinetHeading.current?.focus({ preventScroll: true });
    }
  }, [notice]);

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
      await queryClient.cancelQueries({ queryKey: listKey });
      queryClient.setQueryData<PagedList<Cabinet>>(
        [...listKey, "trash"],
        (list) => withoutItem(list, cabinet.id),
      );
      for (const queryKey of [
        cabinetKey(cabinet.id),
        listKey,
        bookmarkAccess.scopeKey,
      ])
        void queryClient.invalidateQueries({ queryKey });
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
  const entrySections = [
    { type: "bookmark", query: bookmarks, access: bookmarkAccess },
    { type: "note", query: notes, access: noteAccess },
    { type: "movie", query: movies, access: movieAccess },
    { type: "physical_item", query: physicalItems, access: physicalItemAccess },
    { type: "image", query: images, access: imageAccess },
  ] as const;
  const allQueries = [cabinets, ...entrySections.map(({ query }) => query)];
  const isEmpty = allQueries.every(
    (query) =>
      query.isSuccess &&
      !query.hasNextPage &&
      query.data.pages.every(({ items }) => items.length === 0),
  );
  const showCabinets =
    filter === "cabinet" ||
    (filter === "all" &&
      (cabinets.data?.pages.some(({ items }) => items.length > 0) ||
        cabinets.hasNextPage ||
        cabinets.isError ||
        action.isPending ||
        undoCabinet ||
        notice ||
        error));

  return (
    <div className="workshop-page">
      <ScenicHeader className="workshop-banner trash-intro">
        <div className="trash-intro-copy">
          <Link className="cabinet-back" to="/dashboard">
            <ArrowLeft size={18} aria-hidden="true" /> Your cabinets
          </Link>
          <PageHeader
            title="Trash"
            description="Restore cabinets and items you moved here, or delete them for good."
          />
        </div>
        <div className="trash-illustration" aria-hidden="true">
          <div className="trash-illustration-box">
            <RotateCcw size={30} strokeWidth={2.3} />
          </div>
          <img src={cubbyLogo} alt="" width={96} height={96} />
        </div>
      </ScenicHeader>
      <div className="trash-workbench">
        <fieldset className="trash-filters">
          <legend>Filter by type</legend>
          {compact ? (
            <label className="mobile-picker">
              <span className="sr-only">Filter by type</span>
              <select
                value={filter}
                onChange={(event) =>
                  setFilter(event.target.value as TrashFilter)
                }
              >
                {trashFilters.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="trash-filter-options">
              {trashFilters.map(({ value, label, Icon }) => (
                <label className="trash-filter" key={value}>
                  <input
                    type="radio"
                    name="trash-type"
                    value={value}
                    checked={filter === value}
                    onChange={() => setFilter(value)}
                  />
                  <span>
                    <Icon size={17} aria-hidden="true" />
                    {label}
                  </span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
        {filter === "all" && allQueries.some((query) => query.isPending) && (
          <p className="trash-loading" role="status">
            Loading Trash…
          </p>
        )}
        {filter === "all" && isEmpty && (
          <div className="trash-empty">
            <Trash2 size={26} aria-hidden="true" />
            <div>
              <h2>Trash is empty</h2>
              <p>Cabinets and items you move to Trash will appear here.</p>
            </div>
          </div>
        )}
        <div className="cabinet-trash-layout">
          {showCabinets && (
            <section
              className="content-panel cabinet-panel cabinet-recovery-panel"
              aria-labelledby="trash-heading"
            >
              <div className="panel-heading">
                <span
                  className="section-icon cabinet-section-icon"
                  aria-hidden="true"
                >
                  <Archive size={22} />
                </span>
                <h2 id="trash-heading" ref={cabinetHeading} tabIndex={-1}>
                  Trashed cabinets
                </h2>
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
              <CabinetPager query={cabinets} pagination={pagination} />
              <CabinetCollection
                kind="trash"
                query={cabinets}
                pagination={pagination}
                empty={
                  filter === "cabinet" && (
                    <div className="cabinet-empty">
                      <Archive size={26} aria-hidden="true" />
                      <div>
                        <strong>No trashed cabinets</strong>
                      </div>
                    </div>
                  )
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
                            className="cabinet-button trash-restore-button"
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
          )}
          {entrySections.map((section) => (
            <TrashedEntries
              key={section.type}
              {...section}
              visible={filter === "all" || filter === section.type}
              showEmpty={filter === section.type}
            />
          ))}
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
