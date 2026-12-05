import { api } from "../api";
import type { EntryType } from "../entries/entries-api";
import { entryTypes } from "../entries/entry-type-info";

type CollectionTotals = { cabinets: number; shelves: number; entries: number };
type TypeCount = { type: EntryType; count: number };
type CategoryCount = { categoryId: string | null; name: string; count: number };
type RecentEntry = {
  id: string;
  title: string;
  type: EntryType;
  createdAt: string;
  cabinetId: string;
  cabinetName: string;
  shelfId: string;
  shelfName: string;
};

export type AnalyticsSummary = {
  totals: CollectionTotals;
  byType: TypeCount[];
  byCategory: CategoryCount[];
  recentEntries: RecentEntry[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isEntryType(value: unknown): value is EntryType {
  return typeof value === "string" && Object.hasOwn(entryTypes, value);
}

function isTypeCount(value: unknown): value is TypeCount {
  return isRecord(value) && isEntryType(value.type) && isCount(value.count);
}

function isCategoryCount(value: unknown): value is CategoryCount {
  return (
    isRecord(value) &&
    (value.categoryId === null || typeof value.categoryId === "string") &&
    typeof value.name === "string" &&
    isCount(value.count)
  );
}

function isRecentEntry(value: unknown): value is RecentEntry {
  return (
    isRecord(value) &&
    isEntryType(value.type) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.cabinetId === "string" &&
    typeof value.cabinetName === "string" &&
    typeof value.shelfId === "string" &&
    typeof value.shelfName === "string"
  );
}

function isAnalyticsSummary(value: unknown): value is AnalyticsSummary {
  if (!isRecord(value)) return false;
  const { totals, byType, byCategory, recentEntries } = value;
  return (
    isRecord(totals) &&
    isCount(totals.cabinets) &&
    isCount(totals.shelves) &&
    isCount(totals.entries) &&
    Array.isArray(byType) &&
    byType.every(isTypeCount) &&
    Array.isArray(byCategory) &&
    byCategory.every(isCategoryCount) &&
    Array.isArray(recentEntries) &&
    recentEntries.length <= 5 &&
    recentEntries.every(isRecentEntry)
  );
}

export async function fetchAnalytics(accessToken: string, signal: AbortSignal) {
  const { data } = await api.get<unknown>("/analytics/summary", {
    headers: { Authorization: "Bearer " + accessToken },
    signal,
    timeout: 25_000,
  });
  if (!isAnalyticsSummary(data)) throw new Error("Invalid analytics summary.");
  return data;
}
