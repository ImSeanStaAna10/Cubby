import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import sharp from "sharp";
import { expect, test } from "vitest";
import { createApp } from "../dist/app.js";
import { createPrisma } from "../dist/database/prisma.js";
import { RequestError } from "../dist/middleware/errors.js";

const firstToken = "fixture.first.signature";
const secondToken = "fixture.second.signature";
const cabinetFields = { name: "Books", color: "#eb843d", icon: "book" };

async function startFixture(onTestFinished, photoOptions = {}) {
  expect(
    process.env.TEST_DATABASE_URL,
    "Use a migrated disposable database.",
  ).toBeTruthy();
  const prisma = createPrisma(process.env.TEST_DATABASE_URL);
  const users = new Map([
    [firstToken, { id: randomUUID(), email: "first@example.test" }],
    [secondToken, { id: randomUUID(), email: "second@example.test" }],
  ]);
  const ids = [...users.values()].map(({ id }) => id);
  const files = new Map();
  const photoStorage = (token) => {
    const userId = users.get(token)?.id;
    const checkOwner = (path) => expect(path.split("/")[0]).toBe(userId);
    return {
      async upload(path, image) {
        checkOwner(path);
        files.set(path, image);
      },
      async sign(path) {
        checkOwner(path);
        if (photoOptions.failSign)
          throw new RequestError(503, "Cabinet photo storage is unavailable.");
        expect(files.has(path)).toBe(true);
        return `https://images.example.test/${path}`;
      },
      async remove(path) {
        checkOwner(path);
        files.delete(path);
      },
    };
  };
  onTestFinished(async () => {
    try {
      await prisma.cabinet.deleteMany({ where: { ownerId: { in: ids } } });
      await prisma.appUser.deleteMany({ where: { id: { in: ids } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const server = createServer(
    createApp(
      prisma,
      async (token) => {
        const user = users.get(token);
        return user
          ? { outcome: "authenticated", user }
          : { outcome: "unauthenticated" };
      },
      undefined,
      photoStorage,
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  function request(method, path, body, token = firstToken) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (body !== undefined && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    return fetch(base + path, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(10000),
    });
  }

  async function createCabinet(fields = cabinetFields, token) {
    const response = await request("POST", "/cabinets", fields, token);
    const body = await response.json();
    expect(response.status, JSON.stringify(body)).toBe(201);
    return body;
  }

  async function createShelf(cabinetId, name, token) {
    const response = await request(
      "POST",
      `/cabinets/${cabinetId}/shelves`,
      { name },
      token,
    );
    const body = await response.json();
    expect(response.status, JSON.stringify(body)).toBe(201);
    return body;
  }

  return { request, createCabinet, createShelf, prisma, files };
}

test("lists four representative objects for an owned active shelf", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf, prisma } =
    await startFixture(onTestFinished);
  const cabinet = await createCabinet();
  const shelf = await createShelf(cabinet.id, "Supplies");
  const path = `/shelves/${shelf.id}/objects`;
  expect(await (await request("GET", path)).json()).toEqual([]);
  await prisma.entry.createMany({
    data: [
      {
        shelfId: shelf.id,
        title: "Older bookmark",
        type: "bookmark",
        createdAt: new Date(1),
      },
      {
        shelfId: shelf.id,
        title: "Latest bookmark",
        type: "bookmark",
        createdAt: new Date(2),
      },
      {
        shelfId: shelf.id,
        title: "Trashed bookmark",
        type: "bookmark",
        createdAt: new Date(3),
        trashedAt: new Date(),
      },
      { shelfId: shelf.id, title: "Note", type: "note" },
      { shelfId: shelf.id, title: "Watchlist", type: "movie" },
      { shelfId: shelf.id, title: "Item", type: "physical_item" },
    ],
  });
  const response = await request("GET", path);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const items = await response.json();
  expect(items.map(({ title }) => title)).toEqual([
    "Latest bookmark",
    "Note",
    "Watchlist",
    "Item",
  ]);
  expect(items.every((item) => item.shelfId === shelf.id)).toBe(true);
  expect((await request("GET", path, undefined, secondToken)).status).toBe(404);
  expect((await request("GET", path, undefined, "")).status).toBe(401);
  expect((await request("DELETE", `/cabinets/${cabinet.id}`)).status).toBe(204);
  expect((await request("GET", path)).status).toBe(404);
});

const stickers = [
  { slot: "top-left", sticker: "flower" },
  { slot: "bottom-right", sticker: "rainbow" },
];

async function photoForm({ type = "image/png", data } = {}) {
  const image =
    data ??
    (await sharp({
      create: {
        width: 1200,
        height: 600,
        channels: 3,
        background: "peachpuff",
      },
    })
      .png()
      .toBuffer());
  const form = new FormData();
  form.set("photo", new Blob([image], { type }), "cabinet.png");
  return form;
}

test("cabinet decorations persist with bounded placement and legacy defaults", async ({
  onTestFinished,
}) => {
  const { createCabinet, request } = await startFixture(onTestFinished);
  const defaultCabinet = await createCabinet();
  expect(defaultCabinet).toMatchObject({ finish: "painted", stickers: [] });
  const decorated = await createCabinet({
    ...cabinetFields,
    finish: "woodgrain",
    stickers,
  });
  const path = `/cabinets/${decorated.id}`;
  expect(decorated).toMatchObject({ finish: "woodgrain", stickers });
  expect(await (await request("GET", path)).json()).toMatchObject({
    finish: "woodgrain",
    stickers,
  });
  const changed = await request("PATCH", path, {
    finish: "checker",
    stickers: [],
  });
  expect(changed.status).toBe(200);
  expect(await changed.json()).toMatchObject({
    finish: "checker",
    stickers: [],
  });

  for (const body of [
    { finish: "metal" },
    { stickers: null },
    { stickers: [{ slot: "middle", sticker: "star" }] },
    { stickers: [{ slot: "top-left", sticker: "custom" }] },
    { stickers: [{ slot: "top-left", sticker: "star", size: 2 }] },
    {
      stickers: [
        { slot: "top-left", sticker: "star" },
        { slot: "top-left", sticker: "heart" },
      ],
    },
    { photoPath: "any-path" },
  ]) {
    expect((await request("PATCH", path, body)).status).toBe(400);
  }
  expect(await (await request("GET", path)).json()).toMatchObject({
    finish: "checker",
    stickers: [],
  });
});

test("cabinet photos are private and survive Trash until removed or permanently deleted", async ({
  onTestFinished,
}) => {
  const { createCabinet, request, files } = await startFixture(onTestFinished);
  const cabinet = await createCabinet({
    ...cabinetFields,
    finish: "woodgrain",
    stickers,
  });
  const path = `/cabinets/${cabinet.id}`;
  const photo = `${path}/photo`;
  const trash = `/cabinets/trash/${cabinet.id}`;
  expect(await (await request("GET", photo)).json()).toEqual({
    photoUrl: null,
  });
  expect((await request("GET", photo, undefined, "")).status).toBe(401);
  expect(
    (await request("PUT", photo, await photoForm(), secondToken)).status,
  ).toBe(404);
  expect(files.size).toBe(0);

  const initial = await request("PUT", photo, await photoForm());
  expect(initial.status).toBe(200);
  expect((await initial.json()).photoUrl).toMatch(
    new RegExp(`/${cabinet.id}/[^/]+[.]webp$`),
  );
  const [[initialPath, image]] = files;
  expect(await sharp(image).metadata()).toMatchObject({
    format: "webp",
    width: 1024,
    height: 512,
  });
  expect((await request("GET", photo, undefined, secondToken)).status).toBe(
    404,
  );
  expect((await request("DELETE", photo, undefined, secondToken)).status).toBe(
    404,
  );
  expect(
    (await request("PUT", photo, await photoForm({ data: "invalid" }))).status,
  ).toBe(415);
  expect(files.has(initialPath)).toBe(true);
  expect(await (await request("GET", path)).json()).not.toHaveProperty(
    "photoPath",
  );

  const replacement = await request("PUT", photo, await photoForm());
  expect(replacement.status).toBe(200);
  const photoResult = await replacement.json();
  expect(files.size).toBe(1);
  expect(files.has(initialPath)).toBe(false);
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("GET", photo)).status).toBe(404);
  expect(files.size).toBe(1);
  const restored = await request("POST", `${trash}/restore`);
  expect(restored.status).toBe(200);
  expect(await restored.json()).toMatchObject({
    finish: "woodgrain",
    stickers,
  });
  expect(await (await request("GET", photo)).json()).toEqual(photoResult);

  expect((await request("DELETE", photo)).status).toBe(204);
  expect(files.size).toBe(0);
  expect(await (await request("GET", photo)).json()).toEqual({
    photoUrl: null,
  });
  expect((await request("PUT", photo, await photoForm())).status).toBe(200);
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("DELETE", `${trash}?confirm=true`)).status).toBe(204);
  expect(files.size).toBe(0);
});

test("a failed signing operation leaves the previous cabinet photo intact", async ({
  onTestFinished,
}) => {
  const photoOptions = { failSign: false };
  const { createCabinet, request, files } = await startFixture(
    onTestFinished,
    photoOptions,
  );
  const { id } = await createCabinet();
  const path = `/cabinets/${id}/photo`;
  const initial = await request("PUT", path, await photoForm());
  expect(initial.status).toBe(200);
  const initialPhoto = await initial.json();
  photoOptions.failSign = true;
  expect((await request("PUT", path, await photoForm())).status).toBe(503);
  photoOptions.failSign = false;
  expect(await (await request("GET", path)).json()).toEqual(initialPhoto);
  expect(files.size).toBe(1);
});

test("cabinet CRUD validates inputs and pages only the verified owner's cabinets", async ({
  onTestFinished,
}) => {
  const { request, createCabinet } = await startFixture(onTestFinished);
  expect((await request("GET", "/cabinets", undefined, "")).status).toBe(401);
  expect((await request("GET", "/cabinets?limit=0")).status).toBe(400);
  for (const extra of [
    { ownerId: randomUUID() },
    { color: "orange" },
    { name: " " },
    { icon: "<svg>" },
  ]) {
    expect(
      (await request("POST", "/cabinets", { ...cabinetFields, ...extra }))
        .status,
    ).toBe(400);
  }

  const cabinet = await createCabinet({
    ...cabinetFields,
    name: "  Books  ",
    color: "#EB843D",
  });
  await createCabinet({ ...cabinetFields, name: "Second" });
  const other = await createCabinet(
    { ...cabinetFields, name: "Private" },
    secondToken,
  );
  expect(cabinet).toMatchObject({ ...cabinetFields, trashedAt: null });
  expect(cabinet).not.toHaveProperty("ownerId");
  const read = await request("GET", `/cabinets/${cabinet.id}`);
  expect(read.headers.get("cache-control")).toBe("no-store");
  expect(await read.json()).toEqual(cabinet);
  const update = await request("PATCH", `/cabinets/${cabinet.id}`, {
    icon: "bookmark",
  });
  expect(update.status).toBe(200);
  expect(await update.json()).toMatchObject({
    name: "Books",
    icon: "bookmark",
  });

  const page = await (await request("GET", "/cabinets?limit=1")).json();
  const next = await (
    await request("GET", `/cabinets?limit=1&offset=${page.nextOffset}`)
  ).json();
  expect(page.nextOffset).toBe(1);
  expect(next.nextOffset).toBeNull();
  expect(
    new Set([...page.items, ...next.items].map(({ name }) => name)),
  ).toEqual(new Set(["Books", "Second"]));
  const otherList = await (
    await request("GET", "/cabinets", undefined, secondToken)
  ).json();
  expect(otherList.items).toEqual([other]);
  expect(
    (await request("GET", `/cabinets/${cabinet.id}`, undefined, secondToken))
      .status,
  ).toBe(404);
  expect(
    (
      await request(
        "PATCH",
        `/cabinets/${cabinet.id}`,
        { name: "Wrong" },
        secondToken,
      )
    ).status,
  ).toBe(404);
  expect(
    (await request("DELETE", `/cabinets/${cabinet.id}`, undefined, secondToken))
      .status,
  ).toBe(404);
});

test("shelf CRUD persists order and rejects duplicates, stale orders, and foreign shelves", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf } =
    await startFixture(onTestFinished);
  const { id } = await createCabinet();
  const path = `/cabinets/${id}/shelves`;
  expect(
    await (await request("PUT", `${path}/order`, { shelfIds: [] })).json(),
  ).toEqual([]);
  const [first, second] = await Promise.all([
    createShelf(id, "One"),
    createShelf(id, "Two"),
  ]);
  expect(new Set([first.position, second.position])).toEqual(new Set([0, 1]));
  const rename = await request("PATCH", `/shelves/${first.id}`, {
    name: "  Favorites  ",
  });
  expect(await rename.json()).toMatchObject({ name: "Favorites" });
  const otherCabinet = await createCabinet(cabinetFields, secondToken);
  const foreign = await createShelf(otherCabinet.id, "Other", secondToken);
  expect((await request("GET", path, undefined, secondToken)).status).toBe(404);
  expect(
    (await request("POST", path, { name: "Wrong" }, secondToken)).status,
  ).toBe(404);
  expect(
    (
      await request(
        "PATCH",
        `/shelves/${first.id}`,
        { name: "Wrong" },
        secondToken,
      )
    ).status,
  ).toBe(404);
  expect(
    (await request("DELETE", `/shelves/${first.id}`, undefined, secondToken))
      .status,
  ).toBe(404);

  const orderBefore = await (await request("GET", path)).json();
  const reversed = orderBefore.map(({ id }) => id).reverse();
  const reorder = await request("PUT", `${path}/order`, { shelfIds: reversed });
  expect(reorder.status).toBe(200);
  expect(
    (await reorder.json()).map(({ id, position }) => [id, position]),
  ).toEqual(reversed.map((id, position) => [id, position]));
  for (const [shelfIds, code] of [
    [[first.id, first.id], 400],
    [[first.id], 409],
    [[first.id, foreign.id], 409],
  ]) {
    expect((await request("PUT", `${path}/order`, { shelfIds })).status).toBe(
      code,
    );
  }
  expect(
    (await (await request("GET", path)).json()).map(({ id }) => id),
  ).toEqual(reversed);
  expect((await request("DELETE", `/shelves/${first.id}`)).status).toBe(204);
  expect(
    (await (await request("GET", path)).json()).map(({ id }) => id),
  ).toEqual([second.id]);
});

test("Trash hides the cabinet tree, restores shelves intact, and purges only after confirmation", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf, prisma } =
    await startFixture(onTestFinished);
  const { id } = await createCabinet();
  const first = await createShelf(id, "One");
  const second = await createShelf(id, "Two");
  const base = `/cabinets/${id}`;
  const trash = `/cabinets/trash/${id}`;
  const order = [second.id, first.id];
  expect(
    (await request("PUT", `${base}/shelves/order`, { shelfIds: order })).status,
  ).toBe(200);
  expect((await request("DELETE", `${trash}?confirm=true`)).status).toBe(404);
  expect((await request("DELETE", base)).status).toBe(204);
  expect((await request("GET", base)).status).toBe(404);
  expect((await request("GET", `${base}/shelves`)).status).toBe(404);
  expect(
    (await request("PATCH", `/shelves/${first.id}`, { name: "Hidden" })).status,
  ).toBe(404);
  expect((await request("DELETE", `/shelves/${first.id}`)).status).toBe(404);
  expect((await (await request("GET", "/cabinets")).json()).items).toEqual([]);
  expect(
    (await (await request("GET", "/cabinets/trash")).json()).items,
  ).toMatchObject([{ id, trashedAt: expect.any(String) }]);
  expect(
    (
      await (
        await request("GET", "/cabinets/trash", undefined, secondToken)
      ).json()
    ).items,
  ).toEqual([]);
  expect(
    (await request("POST", `${trash}/restore`, undefined, secondToken)).status,
  ).toBe(404);
  expect(
    (await request("DELETE", `${trash}?confirm=true`, undefined, secondToken))
      .status,
  ).toBe(404);
  expect((await request("DELETE", trash)).status).toBe(400);

  expect(
    await (await request("POST", `${trash}/restore`)).json(),
  ).toMatchObject({ ...cabinetFields, trashedAt: null });
  expect(
    (await (await request("GET", `${base}/shelves`)).json()).map(
      ({ id }) => id,
    ),
  ).toEqual(order);
  expect((await request("DELETE", base)).status).toBe(204);
  expect((await request("DELETE", `${trash}?confirm=true`)).status).toBe(204);
  expect(await prisma.shelf.count({ where: { cabinetId: id } })).toBe(0);
  expect((await request("POST", `${trash}/restore`)).status).toBe(404);
  expect(
    (await (await request("GET", "/cabinets/trash")).json()).items,
  ).toEqual([]);
});

test("concurrent restore and permanent delete cannot both succeed", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf, prisma } =
    await startFixture(onTestFinished);
  const { id } = await createCabinet();
  await createShelf(id, "One");
  expect((await request("DELETE", `/cabinets/${id}`)).status).toBe(204);
  const path = `/cabinets/trash/${id}`;
  const [restore, purge] = await Promise.all([
    request("POST", `${path}/restore`),
    request("DELETE", `${path}?confirm=true`),
  ]);
  expect([restore.status, purge.status]).toEqual(
    restore.ok ? [200, 404] : [404, 204],
  );
  expect(await prisma.shelf.count({ where: { cabinetId: id } })).toBe(
    restore.ok ? 1 : 0,
  );
});
