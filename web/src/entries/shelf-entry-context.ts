import { createContext, useContext, useState } from "react";
import type { Entry, EntryFilters, EntryType } from "./entries-api";

export const ShelfEntryContext = createContext<{
  filters: EntryFilters;
  browseAll: boolean;
  linkedEntry?: Pick<Entry, "id" | "type">;
  addType?: EntryType;
  finishAdd: () => void;
  focusAdd: () => void;
  organize: (entry: Entry) => void;
  /** Stops looking for a linked entry after it leaves the shelf. */
  forgetEntry: (id: string) => void;
} | null>(null);

export function useEntryEmptyMessage(
  defaultMessage: string,
  filteredMessage: string,
) {
  const filters = useContext(ShelfEntryContext)?.filters;
  return filters?.categoryId || filters?.tagId
    ? filteredMessage
    : defaultMessage;
}

export function useShelfEntryDialog<Dialog>(type: EntryType, initial: Dialog) {
  const context = useContext(ShelfEntryContext);
  const [dialog, setDialog] = useState(initial);
  const requested = context?.addType === type;
  return {
    dialog: requested ? { kind: "add" as const } : dialog,
    focusAdd: context?.focusAdd,
    setDialog(next: Dialog) {
      setDialog(next);
      if (requested) context?.finishAdd();
    },
  };
}
