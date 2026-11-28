import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

export type EntryClassification = { category: string | null; tags: string[] };
export type EntryFilters = { categoryId?: string; tagId?: string };

const labelFields = { id: true, name: true } as const;

export async function listEntryLabels(prisma: PrismaClient, ownerId: string) {
  const options = {
    where: { ownerId },
    orderBy: { normalizedName: "asc" },
    select: labelFields,
  } as const;
  const [categories, tags] = await Promise.all([
    prisma.entryCategory.findMany(options),
    prisma.tag.findMany(options),
  ]);
  return { categories, tags };
}

async function categoryIdFor(
  tx: Prisma.TransactionClient,
  ownerId: string,
  name: string,
) {
  const normalizedName = name.toLowerCase();
  const key = { ownerId, normalizedName };
  await tx.entryCategory.createMany({
    data: { ...key, name },
    skipDuplicates: true,
  });
  const category = await tx.entryCategory.findUniqueOrThrow({
    where: { ownerId_normalizedName: key },
    select: { id: true },
  });
  return category.id;
}

export async function resolveClassification(
  tx: Prisma.TransactionClient,
  ownerId: string,
  classification: EntryClassification,
) {
  const categoryId = classification.category
    ? await categoryIdFor(tx, ownerId, classification.category)
    : null;
  const names = new Map<string, string>();
  for (const name of classification.tags) {
    const key = name.toLowerCase();
    if (!names.has(key)) names.set(key, name);
  }
  // Insert shared labels in a consistent order for concurrent edits across cabinets.
  const labels = [...names]
    .sort(([left], [right]) => (left < right ? -1 : left === right ? 0 : 1))
    .map(([normalizedName, name]) => ({ ownerId, normalizedName, name }));
  if (labels.length)
    await tx.tag.createMany({ data: labels, skipDuplicates: true });
  const tags = labels.length
    ? await tx.tag.findMany({
        where: {
          ownerId,
          normalizedName: { in: labels.map((label) => label.normalizedName) },
        },
        select: { id: true },
      })
    : [];
  return { categoryId, tags: tags.map(({ id }) => ({ tagId: id })) };
}

export async function classificationUpdate(
  tx: Prisma.TransactionClient,
  ownerId: string,
  classification: EntryClassification,
): Promise<Prisma.EntryUncheckedUpdateInput> {
  const { categoryId, tags } = await resolveClassification(
    tx,
    ownerId,
    classification,
  );
  return { categoryId, tags: { deleteMany: {}, create: tags } };
}
