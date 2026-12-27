import { EntryType, type PrismaClient } from "../../generated/prisma/client.js";

const recentEntryLimit = 5;

type CollectionSummary = {
  cabinets: number;
  shelves: number;
  types: { type: EntryType; count: number }[];
  categories: { categoryId: string; name: string; count: number }[];
  recentEntries: {
    id: string;
    title: string;
    type: EntryType;
    createdAt: string;
    cabinetId: string;
    cabinetName: string;
    shelfId: string;
    shelfName: string;
  }[];
};

export async function getAnalyticsSummary(
  prisma: PrismaClient,
  ownerId: string,
) {
  // One statement reads one snapshot, so concurrent saves cannot split the counts.
  const [summary] = await prisma.$queryRaw<CollectionSummary[]>`
    WITH active_cabinets AS (
      SELECT id, name FROM cabinets
      WHERE owner_id = ${ownerId}::uuid AND trashed_at IS NULL
    ), active_shelves AS (
      SELECT shelf.id, shelf.name,
             cabinet.id AS cabinet_id, cabinet.name AS cabinet_name
      FROM shelves AS shelf
      JOIN active_cabinets AS cabinet ON cabinet.id = shelf.cabinet_id
    ), active_entries AS (
      SELECT entry.id, entry.title, entry.type, entry.category_id,
             entry.created_at, shelf.id AS shelf_id, shelf.name AS shelf_name,
             shelf.cabinet_id, shelf.cabinet_name
      FROM entries AS entry
      JOIN active_shelves AS shelf ON shelf.id = entry.shelf_id
      WHERE entry.trashed_at IS NULL
    )
    SELECT
      (SELECT count(*)::int FROM active_cabinets) AS cabinets,
      (SELECT count(*)::int FROM active_shelves) AS shelves,
      (
        SELECT coalesce(json_agg(counted), '[]') FROM (
          SELECT type, count(*)::int AS count
          FROM active_entries GROUP BY type
        ) AS counted
      ) AS types,
      (
        SELECT coalesce(json_agg(counted), '[]') FROM (
          SELECT category.id AS "categoryId", category.name,
                 count(*)::int AS count
          FROM active_entries AS entry
          JOIN entry_categories AS category ON category.id = entry.category_id
          WHERE category.owner_id = ${ownerId}::uuid
          GROUP BY category.id, category.name
        ) AS counted
      ) AS categories,
      (
        SELECT coalesce(json_agg(recent), '[]') FROM (
          SELECT id, title, type,
                 to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
                 cabinet_id AS "cabinetId", cabinet_name AS "cabinetName",
                 shelf_id AS "shelfId", shelf_name AS "shelfName"
          FROM active_entries AS entry
          ORDER BY entry.created_at DESC, entry.id DESC
          LIMIT ${recentEntryLimit}
        ) AS recent
      ) AS "recentEntries"
  `;
  if (!summary) throw new Error("The analytics summary is missing.");
  const { cabinets, shelves, types, categories, recentEntries } = summary;

  const countsByType = new Map(types.map(({ type, count }) => [type, count]));
  const byType = Object.values(EntryType).map((type) => ({
    type,
    count: countsByType.get(type) ?? 0,
  }));
  const entries = byType.reduce((total, { count }) => total + count, 0);
  const byCategory: {
    categoryId: string | null;
    name: string;
    count: number;
  }[] = categories.toSorted(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const categorized = byCategory.reduce((total, { count }) => total + count, 0);
  if (categorized < entries) {
    byCategory.push({
      categoryId: null,
      name: "Uncategorized",
      count: entries - categorized,
    });
  }

  return {
    totals: { cabinets, shelves, entries },
    byType,
    byCategory,
    recentEntries,
  };
}
