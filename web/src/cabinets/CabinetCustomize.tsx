import { ChevronDown, ImagePlus, Palette } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import "./cabinet-customize.css";

export function CabinetCustomize({
  hasPhoto,
  onEdit,
  onPhoto,
}: {
  hasPhoto: boolean;
  onEdit: () => void;
  onPhoto: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const disclosure = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const photoLabel = hasPhoto ? "Change photo" : "Frame photo";

  useEffect(() => {
    if (!isOpen) return;

    function dismissOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !disclosure.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [isOpen]);

  function closeMenu() {
    setIsOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className="cabinet-customize"
      ref={disclosure}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setIsOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (isOpen && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeMenu();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="cabinet-button cabinet-button-primary cabinet-customize-trigger"
        aria-controls={panelId}
        aria-expanded={isOpen}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setIsOpen((open) => !open);
        }}
      >
        <Palette size={17} aria-hidden="true" /> Customize
        <ChevronDown
          size={15}
          className="cabinet-customize-caret"
          aria-hidden="true"
        />
      </button>
      <div id={panelId} className="cabinet-customize-panel" hidden={!isOpen}>
        <button
          type="button"
          className="cabinet-customize-action"
          aria-labelledby={`${panelId}-edit`}
          aria-describedby={`${panelId}-edit-description`}
          onClick={() => {
            closeMenu();
            onEdit();
          }}
        >
          <Palette size={18} aria-hidden="true" />
          <span>
            <strong id={`${panelId}-edit`}>Edit cabinet</strong>
            <small id={`${panelId}-edit-description`}>
              Color, finish, and stickers
            </small>
          </span>
        </button>
        <button
          type="button"
          className="cabinet-customize-action"
          aria-labelledby={`${panelId}-photo`}
          aria-describedby={`${panelId}-photo-description`}
          onClick={() => {
            closeMenu();
            onPhoto();
          }}
        >
          <ImagePlus size={18} aria-hidden="true" />
          <span>
            <strong id={`${panelId}-photo`}>{photoLabel}</strong>
            <small id={`${panelId}-photo-description`}>
              {hasPhoto
                ? "Replace or remove your photo"
                : "Add a photo to the cabinet door"}
            </small>
          </span>
        </button>
      </div>
    </div>
  );
}
