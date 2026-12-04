import {
  Archive,
  BookOpen,
  Bookmark,
  Camera,
  Cat,
  Cherry,
  ChevronRight,
  Clapperboard,
  Flower2,
  Gamepad2,
  Heart,
  Moon,
  Package,
  Rainbow,
  Sparkles,
  Star,
} from "lucide-react";
import type { CSSProperties } from "react";
import type { ShelfObject } from "../entries/entries-api";
import { ShelfObjects } from "./ShelfObjects";
import "./cabinet-furniture.css";

export const cabinetIcons = [
  { value: "archive", label: "Cabinet", Icon: Archive },
  { value: "book", label: "Book", Icon: BookOpen },
  { value: "bookmark", label: "Bookmark", Icon: Bookmark },
  { value: "camera", label: "Camera", Icon: Camera },
  { value: "movie", label: "Movie", Icon: Clapperboard },
  { value: "game", label: "Game", Icon: Gamepad2 },
  { value: "heart", label: "Heart", Icon: Heart },
  { value: "box", label: "Box", Icon: Package },
];

export const cabinetFinishes = [
  { value: "painted", label: "Painted" },
  { value: "woodgrain", label: "Woodgrain" },
  { value: "checker", label: "Checkerboard" },
] as const;

export const cabinetStickers = [
  { value: "star", label: "Star", Icon: Star, color: "#f4bd45" },
  { value: "heart", label: "Heart", Icon: Heart, color: "#ef8da3" },
  { value: "flower", label: "Flower", Icon: Flower2, color: "#e8a1cc" },
  { value: "sparkle", label: "Sparkle", Icon: Sparkles, color: "#8ebcdc" },
  { value: "moon", label: "Moon", Icon: Moon, color: "#b3a5e6" },
  { value: "cherry", label: "Cherry", Icon: Cherry, color: "#ef8590" },
  { value: "cat", label: "Cat", Icon: Cat, color: "#f5b675" },
  { value: "rainbow", label: "Rainbow", Icon: Rainbow, color: "#f1b275" },
] as const;

export const cabinetStickerSlots = [
  { value: "top-left", label: "Upper left" },
  { value: "top-right", label: "Upper right" },
  { value: "bottom-left", label: "Lower left" },
  { value: "bottom-right", label: "Lower right" },
] as const;

export type CabinetFinish = (typeof cabinetFinishes)[number]["value"];
export type CabinetSticker = (typeof cabinetStickers)[number]["value"];
export type CabinetStickerSlot = (typeof cabinetStickerSlots)[number]["value"];
export type CabinetStickerPlacement = {
  slot: CabinetStickerSlot;
  sticker: CabinetSticker;
};

function FurnitureSticker({ slot, sticker }: CabinetStickerPlacement) {
  const option = cabinetStickers.find(({ value }) => value === sticker);
  if (!option) return null;
  const Sticker = option.Icon;
  return (
    <span
      className="cabinet-furniture-sticker"
      aria-hidden="true"
      data-slot={slot}
      data-sticker={sticker}
      style={{ "--sticker-paint": option.color } as CSSProperties}
    >
      <Sticker strokeWidth={2} />
    </span>
  );
}

function FurnitureInterior({
  shelves,
  selectedShelfIndex,
  selectedEntryId,
  onShelfSelect,
  onEntrySelect,
}: {
  shelves: readonly { id: string; name: string }[];
  selectedShelfIndex?: number;
  selectedEntryId?: string;
  onShelfSelect?: (index: number, trigger: HTMLButtonElement) => void;
  onEntrySelect?: (entry: ShelfObject, trigger: HTMLButtonElement) => void;
}) {
  const compartments = shelves.length ? shelves : [null];
  return (
    <span className="cabinet-furniture-interior">
      {compartments.map((shelf, index) => (
        <span className="cabinet-furniture-shelf" key={shelf?.id ?? "empty"}>
          {shelf &&
            (onShelfSelect ? (
              <button
                type="button"
                className="cabinet-furniture-shelf-button"
                aria-label={`View shelf ${shelf.name}`}
                aria-pressed={index === selectedShelfIndex}
                onClick={(event) => onShelfSelect(index, event.currentTarget)}
              >
                <span
                  className="cabinet-furniture-shelf-label"
                  aria-hidden="true"
                >
                  <span>{shelf.name}</span>
                  <ChevronRight size={13} strokeWidth={2.5} />
                </span>
              </button>
            ) : (
              <span className="cabinet-furniture-shelf-label">
                {shelf.name}
              </span>
            ))}
          {shelf && onEntrySelect && (
            <ShelfObjects
              shelfId={shelf.id}
              selectedEntryId={selectedEntryId}
              onOpen={onEntrySelect}
            />
          )}
        </span>
      ))}
    </span>
  );
}

export function CabinetArtwork({
  color,
  icon,
  finish = "painted",
  stickers = [],
  photoUrl,
  variant = "card",
  open = false,
  shelves = [],
  selectedShelfIndex,
  selectedEntryId,
  onShelfSelect,
  onEntrySelect,
}: {
  color: string;
  icon: string;
  finish?: CabinetFinish;
  stickers?: readonly CabinetStickerPlacement[];
  photoUrl?: string | null;
  variant?: "card" | "showcase" | "preview";
  open?: boolean;
  shelves?: readonly { id: string; name: string }[];
  selectedShelfIndex?: number;
  selectedEntryId?: string;
  onShelfSelect?: (index: number, trigger: HTMLButtonElement) => void;
  onEntrySelect?: (entry: ShelfObject, trigger: HTMLButtonElement) => void;
}) {
  const Icon =
    cabinetIcons.find(({ value }) => value === icon)?.Icon ?? Archive;
  const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : "#eb843d";
  const showcase = variant === "showcase";
  const interactive = showcase && open && !!onShelfSelect && shelves.length > 0;

  function doorStickers(slot: CabinetStickerSlot) {
    return (
      showcase &&
      stickers
        .filter((placement) => placement.slot === slot)
        .map((placement) => (
          <FurnitureSticker key={placement.slot} {...placement} />
        ))
    );
  }

  return (
    <div
      className="cabinet-scene"
      data-finish={finish}
      data-variant={variant}
      data-open={showcase && open}
      style={{ "--furniture-accent": accent } as CSSProperties}
      aria-hidden={interactive ? undefined : true}
    >
      <span className="cabinet-furniture">
        <span className="cabinet-furniture-side" />
        <span className="cabinet-furniture-foot cabinet-furniture-foot-left" />
        <span className="cabinet-furniture-foot cabinet-furniture-foot-right" />
        <span className="cabinet-furniture-case">
          {showcase && (
            <FurnitureInterior
              shelves={shelves}
              selectedShelfIndex={selectedShelfIndex}
              selectedEntryId={selectedEntryId}
              onShelfSelect={interactive ? onShelfSelect : undefined}
              onEntrySelect={interactive ? onEntrySelect : undefined}
            />
          )}
          <span
            className="cabinet-furniture-hinge cabinet-furniture-hinge-left"
            aria-hidden="true"
          >
            <span className="cabinet-furniture-door cabinet-furniture-door-left">
              <span className="cabinet-furniture-plaque">
                <Icon strokeWidth={1.9} />
              </span>
              {doorStickers("top-left")}
            </span>
            {showcase && <span className="cabinet-furniture-door-back" />}
          </span>
          <span
            className="cabinet-furniture-hinge cabinet-furniture-hinge-right"
            aria-hidden="true"
          >
            <span className="cabinet-furniture-door cabinet-furniture-door-right">
              {photoUrl && (
                <span className="cabinet-furniture-photo">
                  <img
                    key={photoUrl}
                    src={photoUrl}
                    alt=""
                    loading={variant === "card" ? "lazy" : "eager"}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(event) => {
                      event.currentTarget.hidden = true;
                    }}
                  />
                </span>
              )}
              {doorStickers("top-right")}
            </span>
            {showcase && <span className="cabinet-furniture-door-back" />}
          </span>
          <span className="cabinet-furniture-drawer" />
        </span>
        <span className="cabinet-furniture-crown" />
        <span className="cabinet-furniture-base" />
        {stickers
          .filter(({ slot }) => !showcase || slot.startsWith("bottom"))
          .map((placement) => (
            <FurnitureSticker key={placement.slot} {...placement} />
          ))}
      </span>
    </div>
  );
}
