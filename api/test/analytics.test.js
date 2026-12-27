import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { expect, test } from "vitest";
import { createApp } from "../dist/app.js";
import { createPrisma } from "../dist/database/prisma.js";
import { getAnalyticsSummary } from "../dist/modules/analytics/analytics.service.js";

const ownerToken = "analytics.owner.fixture";
const otherToken = "analytics.other.fixture";
const entryTypes = ["bookmark", "note", "movie", "physical_item", "image"];
const summaryPath = "/analytics/summary";

async function expectJson(response, status) {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body;
}

async function startFixture(onTestFinished) {
  expect(
    process.env.TEST_DATABASE_URL,
    "Use a migrated disposable database.",
  ).toBeTruthy();
  const prisma = createPrisma(process.env.TEST_DATABASE_URL);
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const users = new Map([
    [ownerToken, { id: ownerId, email: "owner@example.test" }],
    [otherToken, { id: otherId, email: "other@example.test" }],
  ]);
  const userIds = [ownerId, otherId];
  onTestFinished(async () => {
    try {
      await prisma.cabinet.deleteMany({ where: { ownerId: { in: userIds } } });
      await prisma.appUser.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const app = createApp(prisma, async (token) => {
    const user = users.get(token);
    return user
      ? { outcome: "authenticated", user }
      : { outcome: "unauthenticated" };
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}/api`;

  function request(path, { method = "GET", token = ownerToken, body } = {}) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(origin + path, {
      method,
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  }

  async function seedCabinet(cabinetOwner, name, trashedAt = null) {
    const cabinet = await prisma.cabinet.create({
      data: {
        ownerId: cabinetOwner,
        name,
        trashedAt,
        color: "#eb843d",
        icon: "book",
      },
    });
    const shelf = await prisma.shelf.create({
      data: { cabinetId: cabinet.id, name: `${name} shelf`, position: 0 },
    });
    return { cabinet, shelf };
  }

  return {
    prisma,
    ownerId,
    otherId,
    request,
    seedCabinet,
    summary: async (token = ownerToken) =>
      expectJson(await request(summaryPath, { token }), 200),
  };
}

test("requires authentication and returns an empty summary for a new account", async ({
  onTestFinished,
}) => {
  const { request, otherId } = await startFixture(onTestFinished);
  await expectJson(await request(summaryPath, { token: "" }), 401);
  await expectJson(
    await request(summaryPath, { token: "invalid.analytics.token" }),
    401,
  );
  await expectJson(await request(`${summaryPath}?ownerId=${otherId}`), 400);
  const response = await request(summaryPath);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await expectJson(response, 200)).toEqual({
    totals: { cabinets: 0, shelves: 0, entries: 0 },
    byType: entryTypes.map((type) => ({ type, count: 0 })),
    byCategory: [],
    recentEntries: [],
  });
});

test("counts active owned records and returns only five recent entries in stable order", async ({
  onTestFinished,
}) => {
  const { prisma, ownerId, otherId, seedCabinet, summary } =
    await startFixture(onTestFinished);
  await prisma.appUser.createMany({ data: [{ id: ownerId }, { id: otherId }] });
  const workspace = await seedCabinet(ownerId, "Workshop");
  await seedCabinet(ownerId, "Empty cabinet");
  const hidden = await seedCabinet(ownerId, "Trashed cabinet", new Date());
  const foreign = await seedCabinet(otherId, "Other account");
  const projects = await prisma.entryCategory.create({
    data: { ownerId, name: "Projects", normalizedName: "projects" },
  });
  const supplies = await prisma.entryCategory.create({
    data: { ownerId, name: "Supplies", normalizedName: "supplies" },
  });
  await prisma.entryCategory.create({
    data: { ownerId, name: "Unused", normalizedName: "unused" },
  });
  const base = {
    shelfId: workspace.shelf.id,
    createdAt: new Date("2026-01-02T00:00:00.000Z"),
  };
  const active = await Promise.all([
    prisma.entry.create({
      data: {
        ...base,
        type: "bookmark",
        title: "Project link",
        categoryId: projects.id,
        bookmark: { create: { url: "https://example.test/project" } },
      },
    }),
    prisma.entry.create({
      data: {
        ...base,
        type: "note",
        title: "Project plan",
        description: "Project notes",
        categoryId: projects.id,
      },
    }),
    prisma.entry.create({
      data: {
        ...base,
        type: "movie",
        title: "Project film",
        categoryId: projects.id,
        movie: { create: { kind: "movie", watchStatus: "planned" } },
      },
    }),
    prisma.entry.create({
      data: {
        ...base,
        type: "physical_item",
        title: "Pencil box",
        categoryId: supplies.id,
        physicalItem: { create: { quantity: 30, condition: "New" } },
      },
    }),
    prisma.entry.create({
      data: {
        ...base,
        type: "image",
        title: "Workshop photo",
        attachment: {
          create: {
            storagePath: `${ownerId}/${randomUUID()}.webp`,
            width: 64,
            height: 64,
            sizeBytes: 128,
          },
        },
      },
    }),
    prisma.entry.create({
      data: {
        ...base,
        type: "note",
        title: "Earlier note",
        description: "Older",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    }),
  ]);
  await prisma.entry.createMany({
    data: [
      {
        shelfId: workspace.shelf.id,
        type: "note",
        title: "Individually trashed",
        trashedAt: new Date(),
        categoryId: supplies.id,
      },
      {
        shelfId: hidden.shelf.id,
        type: "note",
        title: "Inside a trashed cabinet",
        categoryId: supplies.id,
      },
      { shelfId: foreign.shelf.id, type: "note", title: "Another user's note" },
    ],
  });

  const result = await summary();
  expect(result.totals).toEqual({ cabinets: 2, shelves: 2, entries: 6 });
  expect(result.byType).toEqual(
    entryTypes.map((type) => ({ type, count: type === "note" ? 2 : 1 })),
  );
  expect(result.byCategory).toEqual([
    { categoryId: projects.id, name: "Projects", count: 3 },
    { categoryId: supplies.id, name: "Supplies", count: 1 },
    { categoryId: null, name: "Uncategorized", count: 2 },
  ]);
  const expectedRecent = active
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    )
    .slice(0, 5)
    .map(({ id, title, type, createdAt }) => ({
      id,
      title,
      type,
      createdAt: createdAt.toISOString(),
      cabinetId: workspace.cabinet.id,
      cabinetName: workspace.cabinet.name,
      shelfId: workspace.shelf.id,
      shelfName: workspace.shelf.name,
    }));
  expect(result.recentEntries).toEqual(expectedRecent);
  expect(await summary(otherToken)).toMatchObject({
    totals: { cabinets: 1, shelves: 1, entries: 1 },
    byType: entryTypes.map((type) => ({
      type,
      count: type === "note" ? 1 : 0,
    })),
    byCategory: [{ categoryId: null, name: "Uncategorized", count: 1 }],
    recentEntries: [
      { title: "Another user's note", cabinetId: foreign.cabinet.id },
    ],
  });
});

test("tracks creation, category changes, moves, and entry and cabinet Trash and restore", async ({
  onTestFinished,
}) => {
  const { prisma, ownerId, seedCabinet, request, summary } =
    await startFixture(onTestFinished);
  await prisma.appUser.create({ data: { id: ownerId } });
  const origin = await seedCabinet(ownerId, "Original");
  const destination = await seedCabinet(ownerId, "Destination");
  const entry = await expectJson(
    await request("/entries", {
      method: "POST",
      body: {
        shelfId: origin.shelf.id,
        type: "note",
        title: "New note",
        description: "Keep this note",
        classification: { category: "Ideas", tags: [] },
      },
    }),
    201,
  );
  expect(await summary()).toMatchObject({
    totals: { cabinets: 2, shelves: 2, entries: 1 },
    byCategory: [{ name: "Ideas", count: 1 }],
    recentEntries: [
      { id: entry.id, shelfId: origin.shelf.id, createdAt: entry.createdAt },
    ],
  });

  await expectJson(
    await request(`/entries/${entry.id}/classification`, {
      method: "PATCH",
      body: { category: "Reference", tags: [] },
    }),
    200,
  );
  await expectJson(
    await request(`/entries/${entry.id}/move`, {
      method: "POST",
      body: { shelfId: destination.shelf.id },
    }),
    200,
  );
  const movedSummary = await summary();
  expect(movedSummary).toMatchObject({
    totals: { cabinets: 2, shelves: 2, entries: 1 },
    byCategory: [{ name: "Reference", count: 1 }],
    recentEntries: [
      {
        id: entry.id,
        cabinetId: destination.cabinet.id,
        shelfId: destination.shelf.id,
        createdAt: entry.createdAt,
      },
    ],
  });

  expect(
    (await request(`/entries/${entry.id}`, { method: "DELETE" })).status,
  ).toBe(204);
  expect(await summary()).toMatchObject({
    totals: { cabinets: 2, shelves: 2, entries: 0 },
    byCategory: [],
    recentEntries: [],
  });
  await expectJson(
    await request(`/entries/trash/${entry.id}/restore`, { method: "POST" }),
    200,
  );
  expect(await summary()).toEqual(movedSummary);

  expect(
    (await request(`/cabinets/${destination.cabinet.id}`, { method: "DELETE" }))
      .status,
  ).toBe(204);
  expect(await summary()).toMatchObject({
    totals: { cabinets: 1, shelves: 1, entries: 0 },
    byCategory: [],
    recentEntries: [],
  });
  await expectJson(
    await request(`/cabinets/trash/${destination.cabinet.id}/restore`, {
      method: "POST",
    }),
    200,
  );
  expect(await summary()).toEqual(movedSummary);
});

test("reads one consistent snapshot while cabinets and entries are being saved", async ({
  onTestFinished,
}) => {
  const { prisma, ownerId, summary } = await startFixture(onTestFinished);
  await prisma.appUser.create({ data: { id: ownerId } });

  // Each transaction adds one cabinet, one shelf, and one note together, so any
  // summary that mixes two snapshots reports different totals.
  const saves = 40;
  let saving = true;
  const writer = (async () => {
    for (let index = 0; index < saves; index += 1) {
      await prisma.cabinet.create({
        data: {
          ownerId,
          name: `Cabinet ${index}`,
          color: "#eb843d",
          icon: "book",
          shelves: {
            create: {
              name: "Shelf",
              position: 0,
              entries: {
                create: {
                  type: "note",
                  title: `Note ${index}`,
                  description: "Saved during a summary",
                },
              },
            },
          },
        },
      });
    }
  })().finally(() => {
    saving = false;
  });

  const seen = new Set();
  while (saving) {
    const { totals, byType, byCategory } = await getAnalyticsSummary(
      prisma,
      ownerId,
    );
    seen.add(totals.entries);
    expect(totals.shelves).toBe(totals.cabinets);
    expect(totals.entries).toBe(totals.cabinets);
    for (const counts of [byType, byCategory])
      expect(counts.reduce((sum, { count }) => sum + count, 0)).toBe(
        totals.entries,
      );
  }
  await writer;

  expect(seen.size).toBeGreaterThan(1);
  expect(await summary()).toMatchObject({
    totals: { cabinets: saves, shelves: saves, entries: saves },
    byCategory: [{ categoryId: null, name: "Uncategorized", count: saves }],
    recentEntries: [{ title: `Note ${saves - 1}` }, {}, {}, {}, {}],
  });
});
