import type { PrismaClient } from "../../generated/prisma/client.js";
import type { CubbyPlan, PlanCommand } from "./cubby-plan.js";

const maxMatches = 20;

function matches(value: string) {
  return {
    contains: value.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
}

function entryMatches(prisma: PrismaClient, ownerId: string, plan: CubbyPlan) {
  if (plan.action === "draft" || plan.action === "clarify") return [];
  const finding = plan.action === "find";
  const query = plan.entryQuery ? matches(plan.entryQuery) : undefined;
  if (!query && !finding) return [];
  if (finding && !query && !plan.entryType && !plan.cabinet && !plan.shelf)
    return [];

  return prisma.entry.findMany({
    where: {
      trashedAt: plan.action === "restore" ? { not: null } : null,
      purgeStartedAt: null,
      type: plan.entryType ?? undefined,
      OR: query
        ? finding
          ? [{ title: query }, { description: query }]
          : [{ title: query }]
        : undefined,
      shelf: {
        name: finding && plan.shelf ? matches(plan.shelf) : undefined,
        cabinet: {
          ownerId,
          trashedAt: null,
          name: finding && plan.cabinet ? matches(plan.cabinet) : undefined,
        },
      },
    },
    select: {
      id: true,
      title: true,
      type: true,
      shelf: {
        select: {
          id: true,
          name: true,
          cabinet: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ title: "asc" }, { id: "asc" }],
    take: maxMatches,
  });
}

function destinationMatches(
  prisma: PrismaClient,
  ownerId: string,
  plan: CubbyPlan,
) {
  if (
    (plan.action !== "draft" && plan.action !== "move") ||
    (!plan.cabinet && !plan.shelf)
  )
    return [];

  return prisma.shelf.findMany({
    where: {
      name: plan.shelf ? matches(plan.shelf) : undefined,
      cabinet: {
        ownerId,
        trashedAt: null,
        name: plan.cabinet ? matches(plan.cabinet) : undefined,
      },
    },
    select: {
      id: true,
      name: true,
      cabinet: { select: { id: true, name: true } },
    },
    orderBy: [{ cabinet: { name: "asc" } }, { position: "asc" }, { id: "asc" }],
    take: maxMatches,
  });
}

export function createCubbyService(prisma: PrismaClient, planner: PlanCommand) {
  return async (
    ownerId: string,
    message: string,
    image?: Express.Multer.File,
  ) => {
    const plan = await planner(message, image);
    if (!plan) return { plan: null, entries: [], shelves: [] };
    const [entries, shelves] = await Promise.all([
      entryMatches(prisma, ownerId, plan),
      destinationMatches(prisma, ownerId, plan),
    ]);
    return { plan, entries, shelves };
  };
}
