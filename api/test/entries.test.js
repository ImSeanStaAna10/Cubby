import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "vitest";
import { createApp } from "../dist/app.js";
import { createPrisma } from "../dist/database/prisma.js";

const ownerToken = "entry.owner.signature";
const otherToken = "entry.other.signature";
const bookmark = {
  type: "bookmark",
  title: "Cabinet ideas",
  url: "https://example.test/ideas",
};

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
  const users = new Map([
    [ownerToken, { id: randomUUID(), email: "owner@example.test" }],
    [otherToken, { id: randomUUID(), email: "other@example.test" }],
  ]);
  const userIds = [...users.values()].map(({ id }) => id);
  onTestFinished(async () => {
    try {
      await prisma.cabinet.deleteMany({ where: { ownerId: { in: userIds } } });
      await prisma.appUser.deleteMany({ where: { id: { in: userIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const server = createServer(
    createApp(prisma, async (token) => {
      const user = users.get(token);
      return user
        ? { outcome: "authenticated", user }
        : { outcome: "unauthenticated" };
    }),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  function request(method, path, body, token = ownerToken) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  }

  async function createCabinet(token) {
    const cabinet = await expectJson(
      await request(
        "POST",
        "/cabinets",
        { name: "Reading room", icon: "book", color: "#eb843d" },
        token,
      ),
      201,
    );
    const shelf = await createShelf(cabinet.id, "Favorites", token);
    return { cabinet, shelf };
  }

  async function createShelf(cabinetId, name, token) {
    return expectJson(
      await request("POST", `/cabinets/${cabinetId}/shelves`, { name }, token),
      201,
    );
  }

  async function createBookmark(shelfId, fields = {}, token) {
    return expectJson(
      await request(
        "POST",
        "/entries",
        { ...bookmark, shelfId, ...fields },
        token,
      ),
      201,
    );
  }

  return { request, createCabinet, createShelf, createBookmark, prisma };
}

test("bookmark fields persist through read and edit and pages stay on the selected shelf", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf, createBookmark, prisma } =
    await startFixture(onTestFinished);
  const { cabinet, shelf } = await createCabinet();
  const list = `/entries?shelfId=${shelf.id}`;
  expect(await expectJson(await request("GET", list), 200)).toEqual({
    items: [],
    nextOffset: null,
  });

  const first = await createBookmark(shelf.id, {
    title: "  Cabinet ideas  ",
    description: "  Plans for a rainy day.  ",
    url: "HTTPS://Example.test/ideas?sort=new#saved",
  });
  expect(first).toMatchObject({
    id: expect.any(String),
    shelfId: shelf.id,
    type: "bookmark",
    title: "Cabinet ideas",
    description: "Plans for a rainy day.",
    url: "https://example.test/ideas?sort=new#saved",
    hostname: "example.test",
    trashedAt: null,
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
  });
  expect(first).not.toHaveProperty("ownerId");
  const path = `/entries/${first.id}`;
  const initialRead = await request("GET", path);
  expect(initialRead.headers.get("cache-control")).toBe("no-store");
  expect(await expectJson(initialRead, 200)).toEqual(first);

  const updated = await expectJson(
    await request("PATCH", path, {
      title: "Shelf ideas",
      description: null,
      url: "http://library.example.test:8080/reference",
    }),
    200,
  );
  expect(updated).toMatchObject({
    ...first,
    title: "Shelf ideas",
    description: null,
    url: "http://library.example.test:8080/reference",
    hostname: "library.example.test",
    updatedAt: expect.any(String),
  });
  expect(await expectJson(await request("GET", path), 200)).toEqual(updated);
  expect(
    await prisma.bookmarkDetail.findUnique({ where: { entryId: first.id } }),
  ).toMatchObject({ url: updated.url });

  const second = await createBookmark(shelf.id, { title: "Reading list" });
  expect(second.description).toBeNull();
  const anotherShelf = await createShelf(cabinet.id, "Projects");
  await createBookmark(anotherShelf.id, { title: "On another shelf" });
  const page = await expectJson(await request("GET", `${list}&limit=1`), 200);
  expect(page).toEqual({ items: [second], nextOffset: 1 });
  expect(
    await expectJson(
      await request("GET", `${list}&limit=1&offset=${page.nextOffset}`),
      200,
    ),
  ).toEqual({ items: [updated], nextOffset: null });
});

test("invalid bookmark input reports its field and leaves the previous values intact", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createBookmark } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const prefix = "https://example.test/";
  const saved = await createBookmark(shelf.id, {
    title: "x".repeat(160),
    description: "文".repeat(2000),
    url: `${prefix}${"a".repeat(2048 - prefix.length)}`,
  });
  const path = `/entries/${saved.id}`;
  for (const [field, value] of [
    ["title", " "],
    ["title", "x".repeat(161)],
    ["description", "x".repeat(2001)],
    ["url", `${saved.url}x`],
    ["url", "javascript:void(0)"],
    ["url", "//example.test/ideas"],
    ["url", "https:///example.test/ideas"],
    ["url", "https://reader:password@example.test/ideas"],
    ["url", " https://example.test/ideas "],
    ["url", "https://example.test/with space"],
    ["url", "https://example.test/notes\nmore"],
  ]) {
    expect(
      await expectJson(await request("PATCH", path, { [field]: value }), 400),
    ).toMatchObject({
      error: { field, message: expect.any(String) },
    });
  }
  expect(await expectJson(await request("GET", path), 200)).toEqual(saved);
  expect((await request("GET", "/entries")).status).toBe(400);
  expect((await request("GET", "/entries?shelfId=invalid")).status).toBe(400);
  expect(
    (await request("GET", `/entries?shelfId=${shelf.id}&limit=0`)).status,
  ).toBe(400);
  expect(
    (
      await request("POST", "/entries", {
        ...bookmark,
        shelfId: shelf.id,
        type: "note",
      })
    ).status,
  ).toBe(400);
  expect((await request("PATCH", path, { shelfId: shelf.id })).status).toBe(
    400,
  );
});

test("every bookmark route enforces owner access", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createBookmark } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const { shelf: otherShelf } = await createCabinet(otherToken);
  const owner = await createBookmark(shelf.id);
  const other = await createBookmark(
    otherShelf.id,
    { title: "Other account" },
    otherToken,
  );
  const ownerList = `/entries?shelfId=${shelf.id}`;
  const ownerPath = `/entries/${owner.id}`;
  const ownerTrash = `/entries/trash/${owner.id}`;

  for (const [method, path, body] of [
    ["GET", ownerList],
    ["POST", "/entries", { ...bookmark, shelfId: shelf.id }],
    ["GET", ownerPath],
    ["PATCH", ownerPath, { title: "Wrong owner" }],
    ["DELETE", ownerPath],
    ["POST", `${ownerTrash}/restore`],
    ["DELETE", `${ownerTrash}?confirm=true`],
  ]) {
    expect((await request(method, path, body, "")).status).toBe(401);
    expect((await request(method, path, body, otherToken)).status).toBe(404);
  }
  expect((await request("GET", "/entries/trash", undefined, "")).status).toBe(
    401,
  );
  expect((await request("GET", `/entries/${other.id}`)).status).toBe(404);
  expect(await expectJson(await request("GET", ownerList), 200)).toEqual({
    items: [owner],
    nextOffset: null,
  });

  expect((await request("DELETE", ownerPath)).status).toBe(204);
  expect(
    await expectJson(
      await request("GET", "/entries/trash", undefined, otherToken),
      200,
    ),
  ).toEqual({ items: [], nextOffset: null });
  expect(
    (await request("POST", `${ownerTrash}/restore`, undefined, otherToken))
      .status,
  ).toBe(404);
  expect(
    (
      await request(
        "DELETE",
        `${ownerTrash}?confirm=true`,
        undefined,
        otherToken,
      )
    ).status,
  ).toBe(404);
});

test("Trash groups bookmarks under the cabinet and preserves independent Trash state after restoration", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf, createBookmark, prisma } =
    await startFixture(onTestFinished);
  const { cabinet, shelf } = await createCabinet();
  const secondShelf = await createShelf(cabinet.id, "Recipes");
  const trashed = await createBookmark(shelf.id, { description: "Save this." });
  const active = await createBookmark(secondShelf.id);
  const list = `/entries?shelfId=${shelf.id}`;
  const cabinetPath = `/cabinets/${cabinet.id}`;
  const cabinetTrash = `/cabinets/trash/${cabinet.id}`;
  const entryPath = `/entries/${trashed.id}`;
  const entryTrash = `/entries/trash/${trashed.id}`;

  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(409);
  expect((await request("DELETE", `${entryTrash}?confirm=true`)).status).toBe(
    404,
  );
  expect((await request("DELETE", entryPath)).status).toBe(204);
  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(409);
  expect((await request("GET", entryPath)).status).toBe(404);
  expect((await request("PATCH", entryPath, { title: "Hidden" })).status).toBe(
    404,
  );
  expect(await expectJson(await request("GET", list), 200)).toEqual({
    items: [],
    nextOffset: null,
  });
  const trash = await expectJson(await request("GET", "/entries/trash"), 200);
  expect(trash).toMatchObject({
    items: [
      {
        ...trashed,
        trashedAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    ],
    nextOffset: null,
  });
  expect((await request("DELETE", entryTrash)).status).toBe(400);
  expect((await request("DELETE", `${entryTrash}?confirm=false`)).status).toBe(
    400,
  );

  expect((await request("DELETE", cabinetPath)).status).toBe(204);
  expect((await request("GET", list)).status).toBe(404);
  expect((await request("GET", `/entries/${active.id}`)).status).toBe(404);
  expect((await request("DELETE", `/entries/${active.id}`)).status).toBe(404);
  expect(
    (await request("POST", "/entries", { ...bookmark, shelfId: shelf.id }))
      .status,
  ).toBe(404);
  expect((await request("POST", `${entryTrash}/restore`)).status).toBe(404);
  expect((await request("DELETE", `${entryTrash}?confirm=true`)).status).toBe(
    404,
  );
  expect(await expectJson(await request("GET", "/entries/trash"), 200)).toEqual(
    { items: [], nextOffset: null },
  );

  expect((await request("POST", `${cabinetTrash}/restore`)).status).toBe(200);
  expect(
    await expectJson(await request("GET", `/entries/${active.id}`), 200),
  ).toEqual(active);
  expect(await expectJson(await request("GET", "/entries/trash"), 200)).toEqual(
    trash,
  );
  const restored = await expectJson(
    await request("POST", `${entryTrash}/restore`),
    200,
  );
  expect(restored).toMatchObject({ ...trashed, updatedAt: expect.any(String) });
  expect(await expectJson(await request("GET", list), 200)).toEqual({
    items: [restored],
    nextOffset: null,
  });

  expect((await request("DELETE", entryPath)).status).toBe(204);
  expect((await request("DELETE", `${entryTrash}?confirm=true`)).status).toBe(
    204,
  );
  expect(
    await prisma.bookmarkDetail.count({ where: { entryId: trashed.id } }),
  ).toBe(0);
  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(204);

  const anotherTrashed = await createBookmark(secondShelf.id);
  expect(
    (await request("DELETE", `/entries/${anotherTrashed.id}`)).status,
  ).toBe(204);
  expect((await request("DELETE", cabinetPath)).status).toBe(204);
  expect((await request("DELETE", `${cabinetTrash}?confirm=true`)).status).toBe(
    204,
  );
  const removedIds = [active.id, anotherTrashed.id];
  expect(await prisma.entry.count({ where: { id: { in: removedIds } } })).toBe(
    0,
  );
  expect(
    await prisma.bookmarkDetail.count({
      where: { entryId: { in: removedIds } },
    }),
  ).toBe(0);
});

test("concurrent bookmark restore and permanent deletion cannot both succeed", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createBookmark, prisma } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const { id } = await createBookmark(shelf.id);
  expect((await request("DELETE", `/entries/${id}`)).status).toBe(204);
  const trash = `/entries/trash/${id}`;
  const [restore, purge] = await Promise.all([
    request("POST", `${trash}/restore`),
    request("DELETE", `${trash}?confirm=true`),
  ]);
  expect([restore.status, purge.status]).toEqual(
    restore.ok ? [200, 404] : [404, 204],
  );
  expect(await prisma.bookmarkDetail.count({ where: { entryId: id } })).toBe(
    restore.ok ? 1 : 0,
  );
});

test("a bookmark created concurrently with shelf deletion is preserved or rejected", async ({
  onTestFinished,
}) => {
  const { request, createCabinet } = await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const [create, remove] = await Promise.all([
    request("POST", "/entries", { ...bookmark, shelfId: shelf.id }),
    request("DELETE", `/shelves/${shelf.id}`),
  ]);
  expect([create.status, remove.status]).toEqual(
    create.ok ? [201, 409] : [404, 204],
  );
  if (create.ok) {
    const saved = await create.json();
    expect(
      await expectJson(await request("GET", `/entries/${saved.id}`), 200),
    ).toEqual(saved);
  }
});
