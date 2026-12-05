import { Bookmark, Film, Image, Package, StickyNote } from "lucide-react";
import type { EntryType } from "./entries-api";

export const entryTypes = {
  bookmark: { label: "Link", plural: "Links", Icon: Bookmark },
  note: { label: "Note", plural: "Notes", Icon: StickyNote },
  movie: { label: "Movie or series", plural: "Movies and series", Icon: Film },
  physical_item: {
    label: "Physical item",
    plural: "Physical items",
    Icon: Package,
  },
  image: { label: "Image", plural: "Images", Icon: Image },
} satisfies Record<
  EntryType,
  { label: string; plural: string; Icon: typeof Bookmark }
>;
