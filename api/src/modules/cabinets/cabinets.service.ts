import { randomUUID } from "node:crypto";
import {
  Prisma,
  type CabinetFinish,
  type PrismaClient,
} from "../../generated/prisma/client.js";
import type {
  PrivateImageStorage,
  PrivateImageStorageFactory,
} from "../../media/private-image-storage.js";
import type { AuthLocals } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";

export type CabinetFields = {
  name: string;
  color: string;
  icon: string;
  finish?: CabinetFinish;
  stickers?: { slot: string; sticker: string }[];
};
export type CabinetPage = { limit: number; offset: number };

const cabinetFields = {
  id: true,
  name: true,
  color: true,
  icon: true,
  finish: true,
  stickers: true,
  trashedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;
const transactionOptions = { maxWait: 10000, timeout: 15000 };

function requireFound<T>(value: T | null | undefined, resource: string): T {
  if (value == null) throw new RequestError(404, `${resource} not found.`);
  return value;
}

export function createCabinetService(
  prisma: PrismaClient,
  makePhotoStorage?: PrivateImageStorageFactory,
) {
  // Shelf writes share the parent lock with cabinet Trash and restore updates.
  function withActiveCabinet<T>(
    ownerId: string,
    target: { cabinetId: string } | { shelfId: string },
    write: (tx: Prisma.TransactionClient, cabinetId: string) => Promise<T>,
  ) {
    return prisma.$transaction(async (tx) => {
      const cabinetId =
        "cabinetId" in target
          ? Prisma.sql`${target.cabinetId}::uuid`
          : Prisma.sql`(SELECT cabinet_id FROM shelves WHERE id = ${target.shelfId}::uuid)`;
      const [cabinet] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM cabinets
        WHERE id = ${cabinetId} AND owner_id = ${ownerId}::uuid
          AND trashed_at IS NULL
        FOR UPDATE
      `;
      const resource = "cabinetId" in target ? "Cabinet" : "Shelf";
      return write(tx, requireFound(cabinet, resource).id);
    }, transactionOptions);
  }

  function photoStorage(accessToken: string) {
    if (!makePhotoStorage) {
      throw new RequestError(503, "Cabinet photo storage is unavailable.");
    }
    return makePhotoStorage(accessToken);
  }

  async function removeUnusedPhoto(storage: PrivateImageStorage, path: string) {
    try {
      await storage.remove(path);
    } catch {
      console.error("Could not remove unused cabinet photo:", path);
    }
  }

  async function activePhotoPath(ownerId: string, id: string) {
    const cabinet = await prisma.cabinet.findFirst({
      where: { id, ownerId, trashedAt: null },
      select: { photoPath: true },
    });
    return requireFound(cabinet, "Cabinet").photoPath;
  }

  function setPhotoPath(ownerId: string, id: string, photoPath: string | null) {
    return withActiveCabinet(ownerId, { cabinetId: id }, async (tx) => {
      const where = { id, ownerId, trashedAt: null };
      const cabinet = await tx.cabinet.findUniqueOrThrow({
        where,
        select: { photoPath: true },
      });
      await tx.cabinet.update({
        where,
        data: { photoPath },
        select: { id: true },
      });
      return cabinet.photoPath;
    });
  }

  async function removeFailedPhoto(
    storage: PrivateImageStorage,
    ownerId: string,
    id: string,
    path: string,
  ) {
    try {
      // Retain the file if the database update committed before the error.
      const cabinet = await prisma.cabinet.findUnique({
        where: { id, ownerId },
        select: { photoPath: true },
      });
      if (cabinet?.photoPath !== path) await removeUnusedPhoto(storage, path);
    } catch {
      console.error("Could not check cabinet photo after a failed save:", path);
    }
  }

  return {
    async list(ownerId: string, { limit, offset }: CabinetPage, trash = false) {
      const rows = await prisma.cabinet.findMany({
        where: { ownerId, trashedAt: trash ? { not: null } : null },
        orderBy: [
          trash ? { trashedAt: "desc" } : { createdAt: "desc" },
          { id: "desc" },
        ],
        skip: offset,
        take: limit + 1,
        select: cabinetFields,
      });
      return {
        items: rows.slice(0, limit),
        nextOffset: rows.length > limit ? offset + limit : null,
      };
    },

    create(ownerId: string, fields: CabinetFields) {
      return prisma.$transaction(async (tx) => {
        await tx.appUser.createMany({
          data: { id: ownerId },
          skipDuplicates: true,
        });
        return tx.cabinet.create({
          data: { ownerId, ...fields },
          select: cabinetFields,
        });
      }, transactionOptions);
    },

    async read(ownerId: string, id: string) {
      return requireFound(
        await prisma.cabinet.findFirst({
          where: { id, ownerId, trashedAt: null },
          select: cabinetFields,
        }),
        "Cabinet",
      );
    },

    async update(ownerId: string, id: string, fields: Partial<CabinetFields>) {
      const [cabinet] = await prisma.cabinet.updateManyAndReturn({
        where: { id, ownerId, trashedAt: null },
        data: fields,
        select: cabinetFields,
      });
      return requireFound(cabinet, "Cabinet");
    },

    async trash(ownerId: string, id: string) {
      const { count } = await prisma.cabinet.updateMany({
        where: { id, ownerId, trashedAt: null },
        data: { trashedAt: new Date() },
      });
      if (!count) throw new RequestError(404, "Cabinet not found.");
    },

    async restore(ownerId: string, id: string) {
      const [cabinet] = await prisma.cabinet.updateManyAndReturn({
        where: { id, ownerId, trashedAt: { not: null } },
        data: { trashedAt: null },
        select: cabinetFields,
      });
      return requireFound(cabinet, "Cabinet");
    },

    async removePermanently({ authUser, accessToken }: AuthLocals, id: string) {
      // The delete and returned path share the same row lock as restore.
      const [cabinet] = await prisma.$queryRaw<{ photo_path: string | null }[]>`
        DELETE FROM cabinets
        WHERE id = ${id}::uuid AND owner_id = ${authUser.id}::uuid
          AND trashed_at IS NOT NULL
        RETURNING photo_path
      `;
      const path = requireFound(cabinet, "Cabinet").photo_path;
      if (path) {
        if (makePhotoStorage)
          await removeUnusedPhoto(photoStorage(accessToken), path);
        else console.error("Could not remove unused cabinet photo:", path);
      }
    },

    async readPhoto({ authUser, accessToken }: AuthLocals, id: string) {
      const path = await activePhotoPath(authUser.id, id);
      return {
        photoUrl: path ? await photoStorage(accessToken).sign(path) : null,
      };
    },

    async uploadPhoto(
      { authUser, accessToken }: AuthLocals,
      id: string,
      image: Buffer,
    ) {
      const ownerId = authUser.id;
      await activePhotoPath(ownerId, id);
      const storage = photoStorage(accessToken);
      const path = `${ownerId}/${id}/${randomUUID()}.webp`;
      let photoUrl: string;
      try {
        await storage.upload(path, image);
        photoUrl = await storage.sign(path);
      } catch (error) {
        await removeUnusedPhoto(storage, path);
        throw error;
      }

      let previous: string | null;
      try {
        previous = await setPhotoPath(ownerId, id, path);
      } catch (error) {
        await removeFailedPhoto(storage, ownerId, id, path);
        throw error;
      }
      if (previous) await removeUnusedPhoto(storage, previous);
      return { photoUrl };
    },

    async clearPhoto({ authUser, accessToken }: AuthLocals, id: string) {
      const previous = await setPhotoPath(authUser.id, id, null);
      if (previous)
        await removeUnusedPhoto(photoStorage(accessToken), previous);
    },

    async listShelves(ownerId: string, cabinetId: string) {
      const cabinet = await prisma.cabinet.findFirst({
        where: { id: cabinetId, ownerId, trashedAt: null },
        select: { shelves: { orderBy: { position: "asc" } } },
      });
      return requireFound(cabinet, "Cabinet").shelves;
    },

    createShelf(ownerId: string, cabinetId: string, name: string) {
      return withActiveCabinet(ownerId, { cabinetId }, async (tx) => {
        const { _max } = await tx.shelf.aggregate({
          where: { cabinetId },
          _max: { position: true },
        });
        return tx.shelf.create({
          data: { cabinetId, name, position: (_max.position ?? -1) + 1 },
        });
      });
    },

    renameShelf(ownerId: string, shelfId: string, name: string) {
      return withActiveCabinet(ownerId, { shelfId }, async (tx, cabinetId) => {
        const [shelf] = await tx.shelf.updateManyAndReturn({
          where: { id: shelfId, cabinetId },
          data: { name },
        });
        return requireFound(shelf, "Shelf");
      });
    },

    removeShelf(ownerId: string, shelfId: string) {
      return withActiveCabinet(ownerId, { shelfId }, async (tx, cabinetId) => {
        const { count } = await tx.shelf.deleteMany({
          where: { id: shelfId, cabinetId },
        });
        if (!count) throw new RequestError(404, "Shelf not found.");
      });
    },

    reorderShelves(ownerId: string, cabinetId: string, shelfIds: string[]) {
      return withActiveCabinet(ownerId, { cabinetId }, async (tx) => {
        const shelves = await tx.shelf.findMany({
          where: { cabinetId },
          orderBy: { position: "asc" },
        });
        const requested = new Set(shelfIds);
        if (
          shelves.length !== requested.size ||
          shelves.some(({ id }) => !requested.has(id))
        ) {
          throw new RequestError(
            409,
            "Send every current shelf in this cabinet once.",
          );
        }
        if (
          shelves.every(
            ({ id, position }, index) =>
              shelfIds[index] === id && position === index,
          )
        ) {
          return shelves;
        }

        // Use temporary negative positions so swapping two shelves cannot collide.
        await tx.$executeRaw`
          UPDATE shelves SET position = -position - 1
          WHERE cabinet_id = ${cabinetId}::uuid
        `;
        const order = Prisma.join(
          shelfIds.map((id) => Prisma.sql`${id}::uuid`),
        );
        await tx.$executeRaw`
          UPDATE shelves AS shelf
          SET position = new_order.ordinality - 1, updated_at = CURRENT_TIMESTAMP
          FROM unnest(ARRAY[${order}]) WITH ORDINALITY AS new_order(id, ordinality)
          WHERE shelf.cabinet_id = ${cabinetId}::uuid AND shelf.id = new_order.id
        `;
        return tx.shelf.findMany({
          where: { cabinetId },
          orderBy: { position: "asc" },
        });
      });
    },
  };
}

export type CabinetService = ReturnType<typeof createCabinetService>;
