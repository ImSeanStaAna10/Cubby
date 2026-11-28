import {
  ArrowLeft,
  ChevronDown,
  ExternalLink,
  Layers3,
  Link2,
  X,
} from "lucide-react";
import { useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { ShelfEntries } from "../entries/ShelfEntries";
import type { Entry } from "../entries/entries-api";
import { CabinetDialog } from "./CabinetDialog";
import type { Shelf } from "./cabinets-api";
import { readShelfLink } from "./shelf-link";
import "./shelf-drawer.css";

type ShelfPreviewProps = {
  cabinetId: string;
  shelfId: string;
  name: string;
  shelves: readonly Shelf[];
  entry?: Pick<Entry, "id" | "type">;
  onShelfChange: (id: string) => void;
  onClose: () => void;
};

const shelfPanelMedia = "(min-width: 57rem)";

function subscribeToShelfPanelWidth(onChange: () => void) {
  const media = window.matchMedia(shelfPanelMedia);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function ShelfPreview({
  cabinetId,
  shelfId,
  name,
  shelves,
  entry,
  onShelfChange,
  onClose,
}: ShelfPreviewProps) {
  const showPanel = useSyncExternalStore(
    subscribeToShelfPanelWidth,
    () => window.matchMedia(shelfPanelMedia).matches,
  );
  const link = readShelfLink(name);
  const title = link?.title ?? name;
  const shelfPicker = shelves.length > 1 && (
    <label className="wardrobe-shelf-switch">
      <span aria-hidden="true">
        <Layers3 size={17} />
        <span>Shelves</span>
        <ChevronDown size={13} />
      </span>
      <select
        aria-label="Switch shelf"
        title="Switch shelf"
        value={shelfId}
        onChange={(event) => onShelfChange(event.target.value)}
      >
        {shelves.map((shelf) => (
          <option key={shelf.id} value={shelf.id}>
            {readShelfLink(shelf.name)?.title ?? shelf.name}
          </option>
        ))}
      </select>
    </label>
  );
  const entries = (
    <ShelfEntries
      key={entry?.id ?? shelfId}
      cabinetId={cabinetId}
      shelfId={shelfId}
      entry={entry}
      shelfLink={link && <ShelfPreviewLink link={link} />}
    />
  );

  return showPanel ? (
    <ShelfPreviewPanel
      title={title}
      onClose={onClose}
      shelfPicker={shelfPicker}
    >
      {entries}
    </ShelfPreviewPanel>
  ) : (
    <CabinetDialog
      title={title}
      pending={false}
      onClose={onClose}
      sheet
      headerAction={shelfPicker}
    >
      {entries}
      <button
        type="button"
        className="cabinet-button cabinet-shelf-back"
        onClick={onClose}
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to cabinet
      </button>
    </CabinetDialog>
  );
}

function ShelfPreviewPanel({
  title,
  onClose,
  children,
  shelfPicker,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  shelfPicker: ReactNode;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    if (!heading.current?.closest("aside")?.contains(document.activeElement)) {
      heading.current?.focus();
    }
  }, [title]);

  return (
    <aside
      className="cabinet-shelf-panel"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          event.target instanceof Element &&
          !event.target.closest("dialog")
        )
          onClose();
      }}
    >
      <header className="cabinet-dialog-header">
        <h2 ref={heading} id={titleId} tabIndex={-1}>
          {title}
        </h2>
        {shelfPicker}
        <button
          type="button"
          className="cabinet-icon-button"
          aria-label="Close shelf details"
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {children}
    </aside>
  );
}

function ShelfPreviewLink({
  link,
}: {
  link: ReturnType<typeof readShelfLink>;
}) {
  if (!link) return null;
  return (
    <>
      <div className="cabinet-link-inspector">
        <div className="cabinet-link-inspector-site">
          <span className="section-icon cabinet-section-icon">
            <Link2 size={21} aria-hidden="true" />
          </span>
          <p>
            <strong>{link.hostname}</strong>
            <span>Opens in a new tab.</span>
          </p>
        </div>
        <dl className="cabinet-link-destination">
          <dt>Destination</dt>
          <dd>{link.href}</dd>
        </dl>
      </div>
      <div className="cabinet-actions cabinet-preview-actions">
        <a
          className="cabinet-button cabinet-button-primary"
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open link <ExternalLink size={17} aria-hidden="true" />
        </a>
      </div>
    </>
  );
}
