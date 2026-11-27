import { withActiveCabinet } from "../../database/active-cabinet.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { RequestError } from "../../middleware/errors.js";

export type BookmarkFields = {
  title: string;
  url: string;
  description?: string | null;
};

type EntryPage = { limit: number; offset: number };

const bookmarkFields = {
  id: true,
  shelfId: true,
  type: true,
  title: true,
  description: true,
  trashedAt: true,
  createdAt: true,
  updatedAt: true,
  bookmark: { select: { url: true } },
} as const satisfies Prisma.EntrySelect;

type BookmarkRow = Prisma.EntryGetPayload<{ select: typeof bookmarkFields }>;

function entryNotFound() {
  return new RequestError(404, "Entry not found.");
}

function presentBookmark({ bookmark, ...entry }: BookmarkRow) {
  if (!bookmark) throw new Error("Bookmark detail is missing.");
  const { url } = bookmark;
  return { ...entry, url, hostname: new URL(url).hostname };
}

export function createEntryService(prisma: PrismaClient) {
  async function listBookmarks(
    where: Prisma.EntryWhereInput,
    { limit, offset }: EntryPage,
    orderBy: Prisma.EntryOrderByWithRelationInput[],
  ) {
    const rows = await prisma.entry.findMany({
      where: { ...where, type: "bookmark" },
      orderBy,
      skip: offset,
      take: limit + 1,
      select: bookmarkFields,
    });
    return {
      items: rows.slice(0, limit).map(presentBookmark),
      nextOffset: rows.length > limit ? offset + limit : null,
    };
  }

  function withBookmark<T>(
    ownerId: string,
    id: string,
    trashed: boolean,
    write: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return withActiveCabinet(
      prisma,
      ownerId,
      { entryId: id },
      async (tx, cabinetId) => {
        const entry = await tx.entry.findFirst({
          where: {
            id,
            type: "bookmark",
            shelf: { cabinetId },
            trashedAt: trashed ? { not: null } : null,
          },
          select: { id: true },
        });
        if (!entry) throw entryNotFound();
        return write(tx);
      },
    );
  }

  return {
    async list(ownerId: string, shelfId: string, page: EntryPage) {
      const cabinet = { ownerId, trashedAt: null };
      const shelf = await prisma.shelf.findFirst({
        where: { id: shelfId, cabinet },
        select: { id: true },
      });
      if (!shelf) throw new RequestError(404, "Shelf not found.");
      return listBookmarks(
        { shelfId, shelf: { cabinet }, trashedAt: null },
        page,
        [{ createdAt: "desc" }, { id: "desc" }],
      );
    },

    listTrash(ownerId: string, page: EntryPage) {
      return listBookmarks(
        {
          shelf: { cabinet: { ownerId, trashedAt: null } },
          trashedAt: { not: null },
        },
        page,
        [{ trashedAt: "desc" }, { id: "desc" }],
      );
    },

    async read(ownerId: string, id: string) {
      const entry = await prisma.entry.findFirst({
        where: {
          id,
          type: "bookmark",
          trashedAt: null,
          shelf: { cabinet: { ownerId, trashedAt: null } },
        },
        select: bookmarkFields,
      });
      if (!entry) throw entryNotFound();
      return presentBookmark(entry);
    },

    create(
      ownerId: string,
      shelfId: string,
      { url, ...fields }: BookmarkFields,
    ) {
      return withActiveCabinet(
        prisma,
        ownerId,
        { shelfId },
        async (tx, cabinetId) => {
          const shelf = await tx.shelf.findFirst({
            where: { id: shelfId, cabinetId },
            select: { id: true },
          });
          if (!shelf) throw new RequestError(404, "Shelf not found.");
          return presentBookmark(
            await tx.entry.create({
              data: {
                ...fields,
                shelfId,
                type: "bookmark",
                bookmark: { create: { url } },
              },
              select: bookmarkFields,
            }),
          );
        },
      );
    },

    update(
      ownerId: string,
      id: string,
      { url, ...fields }: Partial<BookmarkFields>,
    ) {
      return withBookmark(ownerId, id, false, async (tx) =>
        presentBookmark(
          await tx.entry.update({
            where: { id },
            data: {
              ...fields,
              ...(url === undefined ? {} : { bookmark: { update: { url } } }),
            },
            select: bookmarkFields,
          }),
        ),
      );
    },

    trash(ownerId: string, id: string) {
      return withBookmark(ownerId, id, false, async (tx) => {
        await tx.entry.update({
          where: { id },
          data: { trashedAt: new Date() },
        });
      });
    },

    restore(ownerId: string, id: string) {
      return withBookmark(ownerId, id, true, async (tx) =>
        presentBookmark(
          await tx.entry.update({
            where: { id },
            data: { trashedAt: null },
            select: bookmarkFields,
          }),
        ),
      );
    },

    removePermanently(ownerId: string, id: string) {
      return withBookmark(ownerId, id, true, async (tx) => {
        await tx.entry.delete({ where: { id } });
      });
    },
  };
}

export type EntryService = ReturnType<typeof createEntryService>;
