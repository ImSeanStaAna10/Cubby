import { transactionOptions } from "../../database/active-cabinet.js";
import { EntryType, type PrismaClient } from "../../generated/prisma/client.js";

const recentEntryLimit = 5;

export async function getAnalyticsSummary(
  prisma: PrismaClient,
  ownerId: string,
) {
  const activeCabinet = { ownerId, trashedAt: null };
  const activeShelf = { cabinet: activeCabinet };
  const activeEntry = { shelf: activeShelf, trashedAt: null };
  // The interactive transaction applies isolation before the first read.
  const { cabinets, shelves, typeCounts, categories, recentRows } =
    await prisma.$transaction(
      async (tx) => {
        const cabinets = await tx.cabinet.count({ where: activeCabinet });
        const shelves = await tx.shelf.count({ where: activeShelf });
        const typeCounts = await tx.entry.groupBy({
          by: ["type"],
          where: activeEntry,
          _count: { _all: true },
        });
        const categories = await tx.entryCategory.findMany({
          where: { ownerId, entries: { some: activeEntry } },
          select: {
            id: true,
            name: true,
            _count: { select: { entries: { where: activeEntry } } },
          },
        });
        const recentRows = await tx.entry.findMany({
          where: activeEntry,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: recentEntryLimit,
          select: {
            id: true,
            title: true,
            type: true,
            createdAt: true,
            shelf: {
              select: {
                id: true,
                name: true,
                cabinet: { select: { id: true, name: true } },
              },
            },
          },
        });
        return { cabinets, shelves, typeCounts, categories, recentRows };
      },
      { ...transactionOptions, isolationLevel: "RepeatableRead" },
    );

  const countsByType = new Map(
    typeCounts.map(({ type, _count }) => [type, _count._all]),
  );
  const byType = Object.values(EntryType).map((type) => ({
    type,
    count: countsByType.get(type) ?? 0,
  }));
  const entries = byType.reduce((total, { count }) => total + count, 0);
  const byCategory: {
    categoryId: string | null;
    name: string;
    count: number;
  }[] = categories.map(({ id, name, _count }) => ({
    categoryId: id,
    name,
    count: _count.entries,
  }));
  byCategory.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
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
    recentEntries: recentRows.map(({ shelf, ...entry }) => ({
      ...entry,
      cabinetId: shelf.cabinet.id,
      cabinetName: shelf.cabinet.name,
      shelfId: shelf.id,
      shelfName: shelf.name,
    })),
  };
}
