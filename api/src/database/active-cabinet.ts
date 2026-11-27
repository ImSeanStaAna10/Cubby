import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { RequestError } from "../middleware/errors.js";

type CabinetTarget =
  { cabinetId: string } | { shelfId: string } | { entryId: string };

export const transactionOptions = { maxWait: 10000, timeout: 15000 };

export function withActiveCabinet<T>(
  prisma: PrismaClient,
  ownerId: string,
  target: CabinetTarget,
  write: (tx: Prisma.TransactionClient, cabinetId: string) => Promise<T>,
) {
  const [resource, cabinetId] =
    "cabinetId" in target
      ? ["Cabinet", Prisma.sql`${target.cabinetId}::uuid`]
      : "shelfId" in target
        ? [
            "Shelf",
            Prisma.sql`(SELECT cabinet_id FROM shelves WHERE id = ${target.shelfId}::uuid)`,
          ]
        : [
            "Entry",
            Prisma.sql`(
            SELECT shelves.cabinet_id FROM entries
            JOIN shelves ON shelves.id = entries.shelf_id
            WHERE entries.id = ${target.entryId}::uuid
          )`,
          ];

  // Descendant writes share the parent lock with cabinet Trash and restore.
  return prisma.$transaction(async (tx) => {
    const [cabinet] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM cabinets
      WHERE id = ${cabinetId} AND owner_id = ${ownerId}::uuid
        AND trashed_at IS NULL
      FOR UPDATE
    `;
    if (!cabinet) throw new RequestError(404, `${resource} not found.`);
    return write(tx, cabinet.id);
  }, transactionOptions);
}
