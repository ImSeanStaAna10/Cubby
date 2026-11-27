import {
  transactionOptions,
  withActiveCabinet,
} from "../../database/active-cabinet.js";
import type {
  EntryType,
  Prisma,
  PrismaClient,
} from "../../generated/prisma/client.js";
import { RequestError } from "../../middleware/errors.js";
import {
  classificationUpdate,
  listEntryLabels,
} from "./entries.organization.js";
import type {
  EntryClassification,
  EntryFilters,
} from "./entries.organization.js";

type EntryFields = {
  title: string;
  description: string | null;
};

type MovieFields = Pick<
  Prisma.MovieDetailCreateWithoutEntryInput,
  "kind" | "watchStatus"
> & { sourceUrl: string | null; posterUrl: string | null };

type PhysicalItemFields = { quantity: number; condition: string };

export type NewEntryFields =
  | (EntryFields & { type: "bookmark"; url: string })
  | { type: "note"; title: string; description: string }
  | (EntryFields & { type: "movie"; movie: MovieFields })
  | (EntryFields & { type: "physical_item"; physicalItem: PhysicalItemFields });
export type EntryUpdate = Partial<
  EntryFields & {
    url: string;
    movie: Partial<MovieFields>;
    physicalItem: Partial<PhysicalItemFields>;
  }
>;

type EntryPage = { limit: number; offset: number };

const entryFields = {
  id: true,
  shelfId: true,
  type: true,
  title: true,
  description: true,
  trashedAt: true,
  createdAt: true,
  updatedAt: true,
  bookmark: { select: { url: true } },
  movie: {
    select: { kind: true, watchStatus: true, sourceUrl: true, posterUrl: true },
  },
  physicalItem: { select: { quantity: true, condition: true } },
  category: { select: { id: true, name: true } },
  tags: {
    select: { tag: { select: { id: true, name: true } } },
    orderBy: { tag: { normalizedName: "asc" } },
  },
} as const satisfies Prisma.EntrySelect;

type EntryRow = Prisma.EntryGetPayload<{ select: typeof entryFields }>;

function entryNotFound() {
  return new RequestError(404, "Entry not found.");
}

function presentEntry({
  bookmark,
  movie,
  physicalItem,
  tags,
  type,
  ...base
}: EntryRow) {
  const entry = { ...base, tags: tags.map(({ tag }) => tag) };
  if (type === "physical_item") {
    if (!physicalItem) throw new Error("Physical item detail is missing.");
    return { ...entry, type, ...physicalItem };
  }
  if (type === "movie") {
    if (!movie) throw new Error("Movie detail is missing.");
    return { ...entry, type, ...movie };
  }
  if (type === "note") {
    if (entry.description === null) throw new Error("Note body is missing.");
    return { ...entry, type, description: entry.description };
  }
  if (!bookmark) throw new Error("Bookmark detail is missing.");
  const { url } = bookmark;
  return { ...entry, type, url, hostname: new URL(url).hostname };
}

export function createEntryService(prisma: PrismaClient) {
  async function listEntries(
    where: Prisma.EntryWhereInput,
    { limit, offset }: EntryPage,
    orderBy: Prisma.EntryOrderByWithRelationInput[],
  ) {
    const rows = await prisma.entry.findMany({
      where,
      orderBy,
      skip: offset,
      take: limit + 1,
      select: entryFields,
    });
    return {
      items: rows.slice(0, limit).map(presentEntry),
      nextOffset: rows.length > limit ? offset + limit : null,
    };
  }

  function withEntry<T>(
    ownerId: string,
    id: string,
    trashed: boolean,
    write: (tx: Prisma.TransactionClient, type: EntryType) => Promise<T>,
  ) {
    return withActiveCabinet(
      prisma,
      ownerId,
      { entryId: id },
      async (tx, cabinetId) => {
        const entry = await tx.entry.findFirst({
          where: {
            id,
            shelf: { cabinetId },
            trashedAt: trashed ? { not: null } : null,
          },
          select: { type: true },
        });
        if (!entry) throw entryNotFound();
        return write(tx, entry.type);
      },
    );
  }

  return {
    async list(
      ownerId: string,
      shelfId: string,
      type: EntryType,
      page: EntryPage,
      filters: EntryFilters = {},
    ) {
      const cabinet = { ownerId, trashedAt: null };
      const shelf = await prisma.shelf.findFirst({
        where: { id: shelfId, cabinet },
        select: { id: true },
      });
      if (!shelf) throw new RequestError(404, "Shelf not found.");
      return listEntries(
        {
          shelfId,
          type,
          shelf: { cabinet },
          trashedAt: null,
          categoryId: filters.categoryId,
          ...(filters.tagId
            ? { tags: { some: { tagId: filters.tagId } } }
            : {}),
        },
        page,
        [{ createdAt: "desc" }, { id: "desc" }],
      );
    },

    listLabels(ownerId: string) {
      return listEntryLabels(prisma, ownerId);
    },

    classify(ownerId: string, id: string, classification: EntryClassification) {
      return withEntry(ownerId, id, false, async (tx) => {
        const data = await classificationUpdate(tx, ownerId, classification);
        return presentEntry(
          await tx.entry.update({ where: { id }, data, select: entryFields }),
        );
      });
    },

    move(ownerId: string, id: string, shelfId: string) {
      return prisma.$transaction(async (tx) => {
        // Moves acquire both cabinet locks in a consistent order.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM cabinets
          WHERE owner_id = ${ownerId}::uuid AND trashed_at IS NULL AND id IN (
            SELECT shelves.cabinet_id FROM entries JOIN shelves ON shelves.id = entries.shelf_id
            WHERE entries.id = ${id}::uuid
            UNION
            SELECT cabinet_id FROM shelves WHERE id = ${shelfId}::uuid
          )
          ORDER BY id FOR UPDATE
        `;
        const cabinets = locked.map((cabinet) => cabinet.id);
        const entry = await tx.entry.findFirst({
          where: {
            id,
            trashedAt: null,
            shelf: { cabinetId: { in: cabinets } },
          },
          select: entryFields,
        });
        if (!entry) throw entryNotFound();
        const destination = await tx.shelf.findFirst({
          where: { id: shelfId, cabinetId: { in: cabinets } },
          select: { id: true },
        });
        if (!destination) throw new RequestError(404, "Shelf not found.");
        if (entry.shelfId === destination.id) return presentEntry(entry);
        return presentEntry(
          await tx.entry.update({
            where: { id },
            data: { shelfId: destination.id },
            select: entryFields,
          }),
        );
      }, transactionOptions);
    },

    listTrash(ownerId: string, type: EntryType, page: EntryPage) {
      return listEntries(
        {
          type,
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
          trashedAt: null,
          shelf: { cabinet: { ownerId, trashedAt: null } },
        },
        select: entryFields,
      });
      if (!entry) throw entryNotFound();
      return presentEntry(entry);
    },

    create(ownerId: string, shelfId: string, fields: NewEntryFields) {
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
          const { type, title, description } = fields;
          return presentEntry(
            await tx.entry.create({
              data: {
                shelfId,
                type,
                title,
                description,
                ...(fields.type === "bookmark"
                  ? { bookmark: { create: { url: fields.url } } }
                  : {}),
                ...(fields.type === "movie"
                  ? { movie: { create: fields.movie } }
                  : {}),
                ...(fields.type === "physical_item"
                  ? { physicalItem: { create: fields.physicalItem } }
                  : {}),
              },
              select: entryFields,
            }),
          );
        },
      );
    },

    update(
      ownerId: string,
      id: string,
      readFields: (type: EntryType) => EntryUpdate,
    ) {
      return withEntry(ownerId, id, false, async (tx, type) => {
        const { url, movie, physicalItem, ...fields } = readFields(type);
        return presentEntry(
          await tx.entry.update({
            where: { id },
            data: {
              ...fields,
              ...(url === undefined ? {} : { bookmark: { update: { url } } }),
              ...(movie === undefined ? {} : { movie: { update: movie } }),
              ...(physicalItem === undefined
                ? {}
                : { physicalItem: { update: physicalItem } }),
            },
            select: entryFields,
          }),
        );
      });
    },

    trash(ownerId: string, id: string) {
      return withEntry(ownerId, id, false, async (tx) => {
        await tx.entry.update({
          where: { id },
          data: { trashedAt: new Date() },
        });
      });
    },

    restore(ownerId: string, id: string) {
      return withEntry(ownerId, id, true, async (tx) =>
        presentEntry(
          await tx.entry.update({
            where: { id },
            data: { trashedAt: null },
            select: entryFields,
          }),
        ),
      );
    },

    removePermanently(ownerId: string, id: string) {
      return withEntry(ownerId, id, true, async (tx) => {
        await tx.entry.delete({ where: { id } });
      });
    },
  };
}

export type EntryService = ReturnType<typeof createEntryService>;
