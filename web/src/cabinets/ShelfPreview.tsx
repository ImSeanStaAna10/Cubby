import { ExternalLink, Link2, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { ShelfBookmarks } from "../entries/ShelfBookmarks";
import { ShelfNotes } from "../entries/ShelfNotes";
import { ShelfPhysicalItems } from "../entries/ShelfPhysicalItems";
import { ShelfMovies } from "../entries/ShelfMovies";
import { CabinetDialog } from "./CabinetDialog";
import { readShelfLink } from "./shelf-link";

type ShelfPreviewProps = {
  shelfId: string;
  name: string;
  onClose: () => void;
};

const shelfPanelMedia = "(min-width: 57rem)";

function subscribeToShelfPanelWidth(onChange: () => void) {
  const media = window.matchMedia(shelfPanelMedia);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function ShelfPreview({ shelfId, name, onClose }: ShelfPreviewProps) {
  const showPanel = useSyncExternalStore(
    subscribeToShelfPanelWidth,
    () => window.matchMedia(shelfPanelMedia).matches,
  );
  const link = readShelfLink(name);
  const title = link?.title ?? name;

  return showPanel ? (
    <ShelfPreviewPanel title={title} link={link} onClose={onClose}>
      <ShelfBookmarks shelfId={shelfId} />
      <ShelfNotes shelfId={shelfId} />
      <ShelfMovies shelfId={shelfId} />
      <ShelfPhysicalItems shelfId={shelfId} />
    </ShelfPreviewPanel>
  ) : (
    <CabinetDialog title={title} pending={false} onClose={onClose} sheet>
      <ShelfPreviewLink link={link} />
      <ShelfBookmarks shelfId={shelfId} />
      <ShelfNotes shelfId={shelfId} />
      <ShelfMovies shelfId={shelfId} />
      <ShelfPhysicalItems shelfId={shelfId} />
      <button
        type="button"
        className="cabinet-button cabinet-shelf-back"
        onClick={onClose}
      >
        Back to cabinet
      </button>
    </CabinetDialog>
  );
}

function ShelfPreviewPanel({
  title,
  link,
  onClose,
  children,
}: {
  title: string;
  link: ReturnType<typeof readShelfLink>;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    heading.current?.focus();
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
        <button
          type="button"
          className="cabinet-icon-button"
          aria-label="Close shelf details"
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <ShelfPreviewLink link={link} />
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
