import { randomUUID } from "node:crypto";
import sharp from "sharp";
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
import type { AuthLocals } from "../../middleware/auth.js";
import { maxImageBytes, normalizeImage } from "../../media/normalize-image.js";
import { requireEntryImageStorage } from "../../media/entry-image-storage.js";
import type { PrivateImageStorageFactory } from "../../media/private-image-storage.js";
import {
  classificationUpdate,
  listEntryLabels,
  resolveClassification,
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

export type EntrySearch = EntryFilters & {
  text: string;
  cabinetId?: string;
  shelfId?: string;
  type?: EntryType;
  sort: "newest" | "oldest";
  page: EntryPage;
};

function descriptionExcerpt(description: string | null) {
  const text = description?.trim();
  if (!text) return null;
  const characters = [...text];
  return characters.length > 240
    ? `${characters.slice(0, 239).join("")}…`
    : text;
}

const entryFields = {
  id: true,
  shelfId: true,
  type: true,
  title: true,
  description: true,
  trashedAt: true,
  purgeStartedAt: true,
  createdAt: true,
  updatedAt: true,
  bookmark: { select: { url: true } },
  movie: {
    select: { kind: true, watchStatus: true, sourceUrl: true, posterUrl: true },
  },
  physicalItem: { select: { quantity: true, condition: true } },
  attachment: { select: { width: true, height: true, sizeBytes: true } },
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
  attachment,
  bookmark,
  movie,
  physicalItem,
  tags,
  type,
  purgeStartedAt,
  ...base
}: EntryRow) {
  const entry = { ...base, tags: tags.map(({ tag }) => tag) };
  if (type === "image") {
    if (!attachment) throw new Error("Image attachment is missing.");
    return {
      ...entry,
      type,
      ...attachment,
      purgePending: Boolean(purgeStartedAt),
    };
  }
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

export function createEntryService(
  prisma: PrismaClient,
  makeImageStorage?: PrivateImageStorageFactory,
) {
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
    write: (
      tx: Prisma.TransactionClient,
      type: EntryType,
      purgeStartedAt: Date | null,
    ) => Promise<T>,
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
          select: { type: true, purgeStartedAt: true },
        });
        if (!entry) throw entryNotFound();
        return write(tx, entry.type, entry.purgeStartedAt);
      },
    );
  }

  return {
    async createImage(
      { authUser: { id: ownerId }, accessToken }: AuthLocals,
      {
        shelfId,
        title,
        description,
        classification,
      }: EntryFields & {
        shelfId: string;
        classification?: EntryClassification;
      },
      file: Express.Multer.File,
    ) {
      const shelf = await prisma.shelf.findFirst({
        where: { id: shelfId, cabinet: { ownerId, trashedAt: null } },
        select: { id: true },
      });
      if (!shelf) throw new RequestError(404, "Shelf not found.");

      const image = await normalizeImage(file, 2048);
      const { width, height } = await sharp(image).metadata();
      const sizeBytes = image.length;
      if (sizeBytes > maxImageBytes)
        throw new RequestError(413, "Choose a smaller image.", "image");
      const storagePath = `${ownerId}/${randomUUID()}.webp`;
      const storage = requireEntryImageStorage(makeImageStorage, accessToken);

      try {
        await storage.upload(storagePath, image);
        return await withActiveCabinet(
          prisma,
          ownerId,
          { shelfId },
          async (tx, cabinetId) => {
            const shelf = await tx.shelf.findFirst({
              where: { id: shelfId, cabinetId },
              select: { id: true },
            });
            if (!shelf) throw new RequestError(404, "Shelf not found.");
            const labels = classification
              ? await resolveClassification(tx, ownerId, classification)
              : undefined;
            return presentEntry(
              await tx.entry.create({
                data: {
                  shelfId,
                  type: "image",
                  title,
                  description,
                  categoryId: labels?.categoryId,
                  tags: labels && { create: labels.tags },
                  attachment: {
                    create: { storagePath, width, height, sizeBytes },
                  },
                },
                select: entryFields,
              }),
            );
          },
        );
      } catch (error) {
        try {
          // A failed acknowledgement can follow a committed database write.
          const saved = await prisma.attachment.findUnique({
            where: { storagePath },
            select: { entryId: true },
          });
          if (!saved) await storage.remove(storagePath);
        } catch {
          console.error(
            "Could not reconcile the failed entry image upload:",
            storagePath,
          );
        }
        throw error;
      }
    },

    async readImage(
      { authUser: { id: ownerId }, accessToken }: AuthLocals,
      id: string,
    ) {
      const attachment = await prisma.attachment.findFirst({
        where: {
          entryId: id,
          entry: {
            type: "image",
            trashedAt: null,
            shelf: { cabinet: { ownerId, trashedAt: null } },
          },
        },
        select: { storagePath: true },
      });
      if (!attachment) throw entryNotFound();
      const storage = requireEntryImageStorage(makeImageStorage, accessToken);
      return { imageUrl: await storage.sign(attachment.storagePath) };
    },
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

    async search(
      ownerId: string,
      {
        text,
        cabinetId,
        shelfId,
        categoryId,
        tagId,
        type,
        sort,
        page: { limit, offset },
      }: EntrySearch,
    ) {
      // Prisma translates contains into LIKE/ILIKE. Escape literal pattern characters.
      const match = {
        contains: text.replace(/[\\%_]/g, "\\$&"),
        mode: "insensitive",
      } as const;
      const direction = sort === "oldest" ? "asc" : "desc";
      const rows = await prisma.entry.findMany({
        where: {
          type,
          shelfId,
          trashedAt: null,
          shelf: { cabinet: { id: cabinetId, ownerId, trashedAt: null } },
          category: categoryId ? { id: categoryId, ownerId } : undefined,
          tags: tagId ? { some: { tag: { id: tagId, ownerId } } } : undefined,
          OR: text ? [{ title: match }, { description: match }] : undefined,
        },
        orderBy: [{ createdAt: direction }, { id: direction }],
        skip: offset,
        take: limit + 1,
        select: {
          id: true,
          type: true,
          title: true,
          description: true,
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
      return {
        items: rows.slice(0, limit).map(({ description, shelf, ...entry }) => ({
          ...entry,
          descriptionExcerpt: descriptionExcerpt(description),
          cabinetId: shelf.cabinet.id,
          cabinetName: shelf.cabinet.name,
          shelfId: shelf.id,
          shelfName: shelf.name,
        })),
        nextOffset: rows.length > limit ? offset + limit : null,
      };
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

    create(
      ownerId: string,
      shelfId: string,
      fields: NewEntryFields,
      classification?: EntryClassification,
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
          const { type, title, description } = fields;
          const labels = classification
            ? await resolveClassification(tx, ownerId, classification)
            : undefined;
          return presentEntry(
            await tx.entry.create({
              data: {
                shelfId,
                type,
                title,
                description,
                categoryId: labels?.categoryId,
                tags: labels && { create: labels.tags },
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
      return withEntry(ownerId, id, true, async (tx, _type, purgeStartedAt) => {
        if (purgeStartedAt)
          throw new RequestError(
            409,
            "Deletion has started. Retry permanent deletion.",
          );
        return presentEntry(
          await tx.entry.update({
            where: { id },
            data: { trashedAt: null },
            select: entryFields,
          }),
        );
      });
    },

    async removePermanently(
      { authUser: { id: ownerId }, accessToken }: AuthLocals,
      id: string,
    ) {
      const path = await withEntry(
        ownerId,
        id,
        true,
        async (tx, type, purgeStartedAt) => {
          if (type !== "image") {
            await tx.entry.delete({ where: { id } });
            return null;
          }
          if (!makeImageStorage)
            throw new RequestError(
              503,
              "Image storage is unavailable. Try again.",
            );
          const { storagePath } = await tx.attachment.findUniqueOrThrow({
            where: { entryId: id },
            select: { storagePath: true },
          });
          if (!purgeStartedAt)
            await tx.entry.update({
              where: { id },
              data: { purgeStartedAt: new Date() },
            });
          return storagePath;
        },
      );
      if (!path) return;
      await requireEntryImageStorage(makeImageStorage, accessToken).remove(
        path,
      );
      const { count } = await prisma.entry.deleteMany({
        where: {
          id,
          purgeStartedAt: { not: null },
          shelf: { cabinet: { ownerId } },
        },
      });
      if (!count) throw entryNotFound();
    },
  };
}

export type EntryService = ReturnType<typeof createEntryService>;
