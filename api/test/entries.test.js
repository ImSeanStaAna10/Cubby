import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import sharp from "sharp";
import { expect, test } from "vitest";
import { createApp } from "../dist/app.js";
import { createPrisma } from "../dist/database/prisma.js";
import { RequestError } from "../dist/middleware/errors.js";
import { posterFromHtml } from "../dist/modules/entries/movie-preview.js";

const ownerToken = "entry.owner.signature";
const otherToken = "entry.other.signature";
const bookmark = {
  type: "bookmark",
  title: "Cabinet ideas",
  url: "https://example.test/ideas",
};
const note = {
  type: "note",
  title: "Design notes",
  description: "  First idea.\n\n  Follow up on the second idea.\n",
};

async function expectJson(response, status) {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body;
}

async function startFixture(onTestFinished, makeImageStorage) {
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
    createApp(
      prisma,
      async (token) => {
        const user = users.get(token);
        return user
          ? { outcome: "authenticated", user }
          : { outcome: "unauthenticated" };
      },
      undefined,
      undefined,
      undefined,
      makeImageStorage,
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  function request(method, path, body, token = ownerToken) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const multipart = body instanceof FormData;
    if (body !== undefined && !multipart)
      headers["Content-Type"] = "application/json";
    return fetch(base + path, {
      method,
      headers,
      body: body === undefined || multipart ? body : JSON.stringify(body),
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

  async function createNote(shelfId, fields = {}, token) {
    return expectJson(
      await request("POST", "/entries", { ...note, shelfId, ...fields }, token),
      201,
    );
  }

  return {
    request,
    createCabinet,
    createShelf,
    createBookmark,
    createNote,
    prisma,
  };
}

function imageStorageFixture() {
  const files = new Map();
  let failAfterFirst = false;
  return {
    files,
    failNextRemoval() {
      failAfterFirst = true;
    },
    storage: (token) => {
      expect(token).toBe(ownerToken);
      async function removeMany(paths) {
        for (const path of paths) {
          files.delete(path);
          if (failAfterFirst) {
            failAfterFirst = false;
            throw new RequestError(
              503,
              "Image storage is unavailable. Try again.",
            );
          }
        }
      }
      return {
        async upload(path, bytes) {
          files.set(path, bytes);
        },
        async sign(path) {
          expect(files.has(path)).toBe(true);
          return "https://example.test/private-image";
        },
        remove: (path) => removeMany([path]),
        removeMany,
      };
    },
  };
}

async function picture(shelfId, bytes, mime = "image/png") {
  const upload = new FormData();
  upload.set("shelfId", shelfId);
  upload.set("title", "SQL cheat sheet");
  upload.set(
    "classification",
    JSON.stringify({ category: "References", tags: ["SQL"] }),
  );
  const image =
    bytes ??
    (await sharp({
      create: { width: 2500, height: 100, channels: 3, background: "red" },
    })
      .png()
      .toBuffer());
  upload.set("image", new Blob([image], { type: mime }), "reference.png");
  return upload;
}

test("image uploads validate content, store normalized private media, and reopen for the owner", async ({
  onTestFinished,
}) => {
  const fixture = imageStorageFixture();
  const { request, createCabinet, prisma } = await startFixture(
    onTestFinished,
    fixture.storage,
  );
  const { shelf } = await createCabinet(ownerToken);
  const invalid = await picture(shelf.id, "bad bytes");
  await expectJson(await request("POST", "/entries/image", invalid), 415);
  await expectJson(
    await request(
      "POST",
      "/entries/image",
      await picture(shelf.id, Buffer.alloc(5 * 1024 * 1024 + 1)),
    ),
    413,
  );
  const file = await picture(shelf.id);
  await expectJson(
    await request("POST", "/entries/image", file, otherToken),
    404,
  );
  expect(fixture.files.size).toBe(0);

  const entry = await expectJson(
    await request("POST", "/entries/image", file),
    201,
  );
  expect(entry).toMatchObject({
    type: "image",
    title: "SQL cheat sheet",
    width: 2048,
    height: 82,
    category: { name: "References" },
    tags: [{ name: "SQL" }],
  });
  expect(entry).not.toHaveProperty("storagePath");
  const [attachment] = await prisma.attachment.findMany({
    where: { entryId: entry.id },
  });
  expect(attachment.storagePath).toMatch(/^[\w-]+\/[\w-]+\.webp$/);
  expect(
    await sharp(fixture.files.get(attachment.storagePath)).metadata(),
  ).toMatchObject({ format: "webp", width: 2048 });
  await expectJson(
    await request("GET", `/entries/${entry.id}/image`, undefined, otherToken),
    404,
  );
  await expectJson(
    await request("GET", `/entries/${entry.id}/image`, undefined, null),
    401,
  );
  expect(
    await expectJson(await request("GET", `/entries/${entry.id}/image`), 200),
  ).toEqual({ imageUrl: "https://example.test/private-image" });
  expect(
    await expectJson(
      await request(
        "GET",
        `/entries?shelfId=${shelf.id}&type=image&tagId=${entry.tags[0].id}`,
      ),
      200,
    ),
  ).toMatchObject({ items: [entry] });
  expect(
    await expectJson(
      await request("PATCH", `/entries/${entry.id}`, {
        description: "Handy reference",
      }),
      200,
    ),
  ).toMatchObject({ description: "Handy reference" });
});

test("image and cabinet Trash preserve files and retry interrupted permanent deletion", async ({
  onTestFinished,
}) => {
  const fixture = imageStorageFixture();
  const { request, createCabinet } = await startFixture(
    onTestFinished,
    fixture.storage,
  );
  const { cabinet, shelf } = await createCabinet(ownerToken);
  const saved = await expectJson(
    await request("POST", "/entries/image", await picture(shelf.id)),
    201,
  );
  const entry = `/entries/${saved.id}`;
  const trashEntry = `/entries/trash/${saved.id}`;
  expect((await request("DELETE", entry)).status).toBe(204);
  expect(fixture.files.size).toBe(1);
  await expectJson(await request("GET", `${entry}/image`), 404);
  await expectJson(await request("POST", `${trashEntry}/restore`), 200);
  await expectJson(await request("GET", `${entry}/image`), 200);
  expect((await request("DELETE", entry)).status).toBe(204);
  fixture.failNextRemoval();
  await expectJson(await request("DELETE", `${trashEntry}?confirm=true`), 503);
  await expectJson(await request("POST", `${trashEntry}/restore`), 409);
  expect((await request("DELETE", `${trashEntry}?confirm=true`)).status).toBe(
    204,
  );

  await expectJson(
    await request("POST", "/entries/image", await picture(shelf.id)),
    201,
  );
  await expectJson(
    await request("POST", "/entries/image", await picture(shelf.id)),
    201,
  );
  const trashCabinet = `/cabinets/trash/${cabinet.id}`;
  expect((await request("DELETE", `/cabinets/${cabinet.id}`)).status).toBe(204);
  expect(fixture.files.size).toBe(2);
  await expectJson(await request("POST", `${trashCabinet}/restore`), 200);
  expect(fixture.files.size).toBe(2);
  expect((await request("DELETE", `/cabinets/${cabinet.id}`)).status).toBe(204);
  fixture.failNextRemoval();
  await expectJson(
    await request("DELETE", `${trashCabinet}?confirm=true`),
    503,
  );
  await expectJson(await request("POST", `${trashCabinet}/restore`), 409);
  expect((await request("DELETE", `${trashCabinet}?confirm=true`)).status).toBe(
    204,
  );
  expect(fixture.files.size).toBe(0);
});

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
        type: "unsupported",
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

test("notes keep their text and appear only in the requested entry type and shelf", async ({
  onTestFinished,
}) => {
  const {
    request,
    createCabinet,
    createShelf,
    createBookmark,
    createNote,
    prisma,
  } = await startFixture(onTestFinished);
  const { cabinet, shelf } = await createCabinet();
  const savedBookmark = await createBookmark(shelf.id);
  const first = await createNote(shelf.id, { title: "  Design notes  " });
  expect(first).toEqual({
    ...note,
    category: null,
    tags: [],
    id: expect.any(String),
    shelfId: shelf.id,
    trashedAt: null,
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
  });
  const path = `/entries/${first.id}`;
  expect(await expectJson(await request("GET", path), 200)).toEqual(first);

  const changes = {
    title: "Design decisions",
    description: "  Keep the larger drawer.\r\n\r\nLabel the top shelf.\n",
  };
  const edited = await expectJson(await request("PATCH", path, changes), 200);
  expect(edited).toEqual({
    ...first,
    ...changes,
    updatedAt: expect.any(String),
  });
  expect(await expectJson(await request("GET", path), 200)).toEqual(edited);
  expect(
    await prisma.bookmarkDetail.count({ where: { entryId: first.id } }),
  ).toBe(0);

  const second = await createNote(shelf.id, { title: "Drawer dimensions" });
  const otherShelf = await createShelf(cabinet.id, "Elsewhere");
  await createNote(otherShelf.id);
  const list = `/entries?shelfId=${shelf.id}`;
  for (const path of [list, `${list}&type=bookmark`]) {
    expect(await expectJson(await request("GET", path), 200)).toEqual({
      items: [savedBookmark],
      nextOffset: null,
    });
  }
  const noteList = `${list}&type=note&limit=1`;
  const page = await expectJson(await request("GET", noteList), 200);
  expect(page).toEqual({ items: [second], nextOffset: 1 });
  expect(
    await expectJson(
      await request("GET", `${noteList}&offset=${page.nextOffset}`),
      200,
    ),
  ).toEqual({ items: [edited], nextOffset: null });
  for (const listPath of [list, "/entries/trash?limit=1"]) {
    for (const filter of ["type=video", "type=", "type=note&type=bookmark"]) {
      expect((await request("GET", `${listPath}&${filter}`)).status).toBe(400);
    }
  }
});

test("note validation reports the field and applies no part of a rejected edit", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createNote } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const title = "x".repeat(160);
  const description = "📝".repeat(2000);
  const saved = await createNote(shelf.id, { title, description });
  expect(saved).toMatchObject({ title, description });
  const path = `/entries/${saved.id}`;

  for (const [field, value] of [
    ["title", ""],
    ["title", `${title}x`],
    ["description", null],
    ["description", "\n  \t"],
    ["description", "line\u0000break"],
    ["description", `${description}📝`],
    ["url", "https://example.test/notes"],
  ]) {
    expect(
      await expectJson(
        await request("PATCH", path, { title: "Do not save", [field]: value }),
        400,
      ),
    ).toMatchObject({ error: { field, message: expect.any(String) } });
  }
  for (const [field, value] of [
    ["description", undefined],
    ["url", "https://example.test/notes"],
  ]) {
    expect(
      await expectJson(
        await request("POST", "/entries", {
          ...note,
          shelfId: shelf.id,
          [field]: value,
        }),
        400,
      ),
    ).toMatchObject({ error: { field, message: expect.any(String) } });
  }
  expect(await expectJson(await request("GET", path), 200)).toEqual(saved);
});

test("note reads and mutations enforce shelf and entry ownership", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createNote } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const { shelf: otherShelf } = await createCabinet(otherToken);
  const saved = await createNote(shelf.id);
  const other = await createNote(otherShelf.id, {}, otherToken);
  const path = `/entries/${saved.id}`;
  const trashPath = `/entries/trash/${saved.id}`;

  for (const [method, endpoint, body] of [
    ["GET", `/entries?shelfId=${shelf.id}&type=note`],
    ["POST", "/entries", { ...note, shelfId: shelf.id }],
    ["GET", path],
    ["PATCH", path, { description: "Wrong owner" }],
    ["DELETE", path],
  ]) {
    expect((await request(method, endpoint, body, "")).status).toBe(401);
    expect((await request(method, endpoint, body, otherToken)).status).toBe(
      404,
    );
  }
  expect(await expectJson(await request("GET", path), 200)).toEqual(saved);
  expect((await request("GET", `/entries/${other.id}`)).status).toBe(404);

  expect((await request("DELETE", path)).status).toBe(204);
  for (const [method, path] of [
    ["POST", `${trashPath}/restore`],
    ["DELETE", `${trashPath}?confirm=true`],
  ]) {
    expect((await request(method, path, undefined, "")).status).toBe(401);
    expect((await request(method, path, undefined, otherToken)).status).toBe(
      404,
    );
  }
  expect(
    (await request("GET", "/entries/trash?type=note", undefined, "")).status,
  ).toBe(401);
  expect(
    await expectJson(
      await request("GET", "/entries/trash?type=note", undefined, otherToken),
      200,
    ),
  ).toEqual({ items: [], nextOffset: null });
});

test("note Trash preserves the original shelf and respects cabinet Trash", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createShelf, createNote, prisma } =
    await startFixture(onTestFinished);
  const { cabinet, shelf } = await createCabinet();
  const saved = await createNote(shelf.id);
  const anotherShelf = await createShelf(cabinet.id, "Work in progress");
  const active = await createNote(anotherShelf.id);
  const list = `/entries?shelfId=${shelf.id}&type=note`;
  const path = `/entries/${saved.id}`;
  const entryTrash = `/entries/trash/${saved.id}`;
  const noteTrash = "/entries/trash?type=note";
  const cabinetPath = `/cabinets/${cabinet.id}`;
  const cabinetTrash = `/cabinets/trash/${cabinet.id}`;
  const emptyPage = { items: [], nextOffset: null };

  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(409);
  expect((await request("DELETE", `${entryTrash}?confirm=true`)).status).toBe(
    404,
  );
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(409);
  expect((await request("GET", path)).status).toBe(404);
  expect(await expectJson(await request("GET", list), 200)).toEqual(emptyPage);
  const trash = await expectJson(await request("GET", noteTrash), 200);
  expect(trash).toEqual({
    items: [
      {
        ...saved,
        trashedAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    ],
    nextOffset: null,
  });
  expect(await expectJson(await request("GET", "/entries/trash"), 200)).toEqual(
    emptyPage,
  );

  expect((await request("DELETE", cabinetPath)).status).toBe(204);
  expect((await request("GET", list)).status).toBe(404);
  expect((await request("GET", `/entries/${active.id}`)).status).toBe(404);
  expect((await request("POST", `${entryTrash}/restore`)).status).toBe(404);
  expect(await expectJson(await request("GET", noteTrash), 200)).toEqual(
    emptyPage,
  );
  expect((await request("POST", `${cabinetTrash}/restore`)).status).toBe(200);
  expect(await expectJson(await request("GET", noteTrash), 200)).toEqual(trash);
  expect(
    await expectJson(await request("GET", `/entries/${active.id}`), 200),
  ).toEqual(active);

  const restored = await expectJson(
    await request("POST", `${entryTrash}/restore`),
    200,
  );
  expect(restored).toEqual({ ...saved, updatedAt: expect.any(String) });
  expect(await expectJson(await request("GET", list), 200)).toEqual({
    items: [restored],
    nextOffset: null,
  });
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("DELETE", entryTrash)).status).toBe(400);
  expect((await request("DELETE", `${entryTrash}?confirm=true`)).status).toBe(
    204,
  );
  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(204);

  expect((await request("DELETE", cabinetPath)).status).toBe(204);
  expect((await request("DELETE", `${cabinetTrash}?confirm=true`)).status).toBe(
    204,
  );
  expect(
    await prisma.entry.count({ where: { id: { in: [saved.id, active.id] } } }),
  ).toBe(0);
});

test("movie and series fields survive editing, filtering and Trash", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createBookmark, createNote, prisma } =
    await startFixture(onTestFinished);
  const { cabinet, shelf } = await createCabinet();
  const savedBookmark = await createBookmark(shelf.id);
  const savedNote = await createNote(shelf.id);
  const fields = {
    type: "movie",
    shelfId: shelf.id,
    title: "Weekend watch",
    description: "One episode left",
    kind: "series",
    watchStatus: "watching",
    sourceUrl: "https://movies.example.com/title/42",
    posterUrl: "https://images.example.com/42.jpg",
  };
  const saved = await expectJson(
    await request("POST", "/entries", fields),
    201,
  );
  expect(saved).toMatchObject(fields);
  const path = `/entries/${saved.id}`;
  const list = `/entries?shelfId=${shelf.id}`;
  expect(await expectJson(await request("GET", list), 200)).toEqual({
    items: [savedBookmark],
    nextOffset: null,
  });
  expect(
    await expectJson(await request("GET", list + "&type=note"), 200),
  ).toEqual({ items: [savedNote], nextOffset: null });
  expect(
    await expectJson(await request("GET", list + "&type=movie"), 200),
  ).toEqual({ items: [saved], nextOffset: null });
  expect(
    (await request("PATCH", path, { watchStatus: "finished" }, otherToken))
      .status,
  ).toBe(404);
  const invalid = await expectJson(
    await request("PATCH", path, {
      posterUrl: "http://images.example.com/poster.png",
    }),
    400,
  );
  expect(invalid.error.field).toBe("posterUrl");
  const updated = await expectJson(
    await request("PATCH", path, { watchStatus: "finished", posterUrl: null }),
    200,
  );
  expect(updated).toMatchObject({
    kind: "series",
    watchStatus: "finished",
    sourceUrl: fields.sourceUrl,
    posterUrl: null,
  });
  expect(await expectJson(await request("GET", path), 200)).toEqual(updated);
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("GET", path)).status).toBe(404);
  const trashed = await expectJson(
    await request("GET", "/entries/trash?type=movie"),
    200,
  );
  expect(trashed.items[0]).toMatchObject({ id: saved.id, posterUrl: null });
  expect(
    await expectJson(
      await request("POST", `/entries/trash/${saved.id}/restore`),
      200,
    ),
  ).toMatchObject({ shelfId: shelf.id, watchStatus: "finished" });
  expect((await request("DELETE", `/cabinets/${cabinet.id}`)).status).toBe(204);
  expect(
    (await request("DELETE", `/cabinets/trash/${cabinet.id}?confirm=true`))
      .status,
  ).toBe(204);
  expect(
    await prisma.movieDetail.findUnique({ where: { entryId: saved.id } }),
  ).toBeNull();
});

test("movie preview reads public HTTPS image metadata and requires authentication", async ({
  onTestFinished,
}) => {
  const page = new URL("https://movies.example.com/page");
  const html =
    '<head><meta property="og:image" content="/poster.jpg?a=1&amp;b=2"><meta name="twitter:image" content="https://images.example.com/other.jpg"></head>';
  expect(posterFromHtml(html, page)).toBe(
    "https://movies.example.com/poster.jpg?a=1&b=2",
  );
  expect(
    posterFromHtml(
      '<meta property="og:image" content="data:image/png;base64,example">',
      page,
    ),
  ).toBeNull();
  expect(posterFromHtml("<p>No poster</p>", page)).toBeNull();
  const { request } = await startFixture(onTestFinished);
  const path = "/entries/movie-preview";
  expect(
    (await request("POST", path, { sourceUrl: page.href }, "")).status,
  ).toBe(401);
  expect(
    await expectJson(
      await request("POST", path, { sourceUrl: "https://localhost/" }),
      400,
    ),
  ).toMatchObject({ error: { field: "sourceUrl" } });
});

test("physical items preserve quantity and condition through read, list, and edit", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createBookmark } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const bookmark = await createBookmark(shelf.id);
  const saved = await expectJson(
    await request("POST", "/entries", {
      shelfId: shelf.id,
      type: "physical_item",
      title: " USB cables ",
      description: "Spare cables",
      quantity: 3,
      condition: " Good ",
    }),
    201,
  );
  expect(saved).toMatchObject({
    shelfId: shelf.id,
    type: "physical_item",
    title: "USB cables",
    description: "Spare cables",
    quantity: 3,
    condition: "Good",
  });
  const list = `/entries?shelfId=${shelf.id}`;
  expect(await expectJson(await request("GET", list), 200)).toEqual({
    items: [bookmark],
    nextOffset: null,
  });
  expect(
    await expectJson(await request("GET", list + "&type=physical_item"), 200),
  ).toEqual({ items: [saved], nextOffset: null });
  const path = `/entries/${saved.id}`;
  const updated = await expectJson(
    await request("PATCH", path, {
      quantity: 2,
      condition: "One with a worn connector",
    }),
    200,
  );
  expect(updated).toMatchObject({
    quantity: 2,
    condition: "One with a worn connector",
    title: saved.title,
  });
  expect(await expectJson(await request("GET", path), 200)).toEqual(updated);
});

test("physical item validation rejects invalid quantity and condition without partially editing", async ({
  onTestFinished,
}) => {
  const { request, createCabinet } = await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const fields = {
    shelfId: shelf.id,
    type: "physical_item",
    title: "Pencils",
    quantity: 1,
    condition: "New",
  };
  const saved = await expectJson(
    await request("POST", "/entries", fields),
    201,
  );
  const path = `/entries/${saved.id}`;
  const missingQuantity = { ...fields, quantity: undefined };
  expect(
    await expectJson(await request("POST", "/entries", missingQuantity), 400),
  ).toMatchObject({ error: { field: "quantity" } });
  for (const quantity of [0, -1, 1.5, "3", 2147483648, null]) {
    expect(
      await expectJson(
        await request("PATCH", path, {
          title: "Should not be saved",
          quantity,
        }),
        400,
      ),
    ).toMatchObject({ error: { field: "quantity" } });
  }
  for (const condition of [" ", "x".repeat(81), "Broken\0", null]) {
    expect(
      await expectJson(await request("PATCH", path, { condition }), 400),
    ).toMatchObject({ error: { field: "condition" } });
  }
  expect(await expectJson(await request("GET", path), 200)).toEqual(saved);
});

test("physical items respect ownership and preserve their shelf through Trash", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, prisma } = await startFixture(onTestFinished);
  const { cabinet, shelf } = await createCabinet();
  const fields = {
    shelfId: shelf.id,
    type: "physical_item",
    title: "Adapter",
    quantity: 1,
    condition: "Used",
  };
  expect((await request("POST", "/entries", fields, otherToken)).status).toBe(
    404,
  );
  const saved = await expectJson(
    await request("POST", "/entries", fields),
    201,
  );
  const path = `/entries/${saved.id}`;
  const trashPath = `/entries/trash/${saved.id}`;
  const trash = "/entries/trash?type=physical_item";
  expect((await request("GET", path, undefined, "")).status).toBe(401);
  expect((await request("GET", path, undefined, otherToken)).status).toBe(404);
  expect(
    (await request("PATCH", path, { quantity: 2 }, otherToken)).status,
  ).toBe(404);
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("DELETE", `/shelves/${shelf.id}`)).status).toBe(409);
  expect(
    (await request("POST", trashPath + "/restore", undefined, otherToken))
      .status,
  ).toBe(404);
  expect((await request("DELETE", `/cabinets/${cabinet.id}`)).status).toBe(204);
  expect(await expectJson(await request("GET", trash), 200)).toEqual({
    items: [],
    nextOffset: null,
  });
  expect(
    (await request("POST", `/cabinets/trash/${cabinet.id}/restore`)).status,
  ).toBe(200);
  expect(
    (await expectJson(await request("GET", trash), 200)).items[0],
  ).toMatchObject({ id: saved.id, quantity: 1, condition: "Used" });
  expect(
    await expectJson(await request("POST", trashPath + "/restore"), 200),
  ).toMatchObject({
    shelfId: shelf.id,
    quantity: 1,
    condition: "Used",
    trashedAt: null,
  });
  expect((await request("DELETE", path)).status).toBe(204);
  expect((await request("DELETE", trashPath)).status).toBe(400);
  expect((await request("DELETE", trashPath + "?confirm=true")).status).toBe(
    204,
  );
  expect(
    await prisma.physicalItemDetail.findUnique({
      where: { entryId: saved.id },
    }),
  ).toBeNull();
});

test("classifies entries with private reusable labels and combines shelf filters", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createNote, createBookmark } =
    await startFixture(onTestFinished);
  const { shelf } = await createCabinet();
  const first = await createNote(shelf.id, { title: "First note" });
  const second = await createNote(shelf.id, {
    title: "Second note",
    classification: { category: "Ideas", tags: ["Home"] },
  });
  const bookmark = await createBookmark(shelf.id);
  expect(first).toMatchObject({ category: null, tags: [] });
  const classification = (id) => `/entries/${id}/classification`;
  const organized = await expectJson(
    await request("PATCH", classification(first.id), {
      category: " Ideas ",
      tags: ["Home", "home", "urgent"],
    }),
    200,
  );
  expect(organized.category.name).toBe("Ideas");
  expect(organized.tags.map(({ name }) => name)).toEqual(["Home", "urgent"]);
  expect(second.category).toEqual(organized.category);
  expect(second.tags).toEqual([organized.tags[0]]);
  const secondOrganized = await expectJson(
    await request("PATCH", classification(second.id), {
      category: "ideas",
      tags: ["home"],
    }),
    200,
  );
  expect(secondOrganized.category).toEqual(organized.category);
  expect(secondOrganized.tags).toEqual([organized.tags[0]]);
  await expectJson(
    await request("PATCH", classification(bookmark.id), {
      category: "Ideas",
      tags: ["urgent"],
    }),
    200,
  );
  const filter = `/entries?shelfId=${shelf.id}&type=note&categoryId=${organized.category.id}&tagId=${organized.tags[1].id}`;
  expect(await expectJson(await request("GET", filter), 200)).toEqual({
    items: [organized],
    nextOffset: null,
  });
  expect(
    await expectJson(
      await request("GET", "/entries/classification", undefined, otherToken),
      200,
    ),
  ).toEqual({ categories: [], tags: [] });
  expect(
    (
      await request(
        "PATCH",
        classification(first.id),
        { category: null, tags: [] },
        otherToken,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await request("PATCH", classification(first.id), {
        category: "Invalid, category",
        tags: [],
      })
    ).status,
  ).toBe(400);
  const cleared = await expectJson(
    await request("PATCH", classification(first.id), {
      category: null,
      tags: [],
    }),
    200,
  );
  expect(cleared).toMatchObject({ category: null, tags: [] });
  expect(await expectJson(await request("GET", filter), 200)).toEqual({
    items: [],
    nextOffset: null,
  });
});

test("moves an entry across owned cabinets and restores it to the new shelf", async ({
  onTestFinished,
}) => {
  const { request, createCabinet, createNote } =
    await startFixture(onTestFinished);
  const source = await createCabinet();
  const target = await createCabinet();
  const foreign = await createCabinet(otherToken);
  const note = await createNote(source.shelf.id);
  const base = `/entries/${note.id}`;
  const organized = await expectJson(
    await request("PATCH", base + "/classification", {
      category: "Ideas",
      tags: ["Home"],
    }),
    200,
  );
  expect(
    (await request("POST", base + "/move", { shelfId: foreign.shelf.id }))
      .status,
  ).toBe(404);
  expect(
    (
      await request(
        "POST",
        base + "/move",
        { shelfId: foreign.shelf.id },
        otherToken,
      )
    ).status,
  ).toBe(404);
  expect(
    (await request("DELETE", `/cabinets/${target.cabinet.id}`)).status,
  ).toBe(204);
  expect(
    (await request("POST", base + "/move", { shelfId: target.shelf.id }))
      .status,
  ).toBe(404);
  expect(
    (await request("POST", `/cabinets/trash/${target.cabinet.id}/restore`))
      .status,
  ).toBe(200);
  const moved = await expectJson(
    await request("POST", base + "/move", { shelfId: target.shelf.id }),
    200,
  );
  expect(moved).toMatchObject({
    shelfId: target.shelf.id,
    description: note.description,
    category: organized.category,
    tags: organized.tags,
  });
  expect(
    await expectJson(
      await request("GET", `/entries?shelfId=${source.shelf.id}&type=note`),
      200,
    ),
  ).toEqual({ items: [], nextOffset: null });
  expect(
    await expectJson(
      await request("GET", `/entries?shelfId=${target.shelf.id}&type=note`),
      200,
    ),
  ).toEqual({ items: [moved], nextOffset: null });
  expect(
    await expectJson(
      await request("POST", base + "/move", { shelfId: target.shelf.id }),
      200,
    ),
  ).toEqual(moved);
  expect((await request("DELETE", base)).status).toBe(204);
  expect(
    (await request("POST", base + "/move", { shelfId: source.shelf.id }))
      .status,
  ).toBe(404);
  expect(
    await expectJson(
      await request("POST", `/entries/trash/${note.id}/restore`),
      200,
    ),
  ).toMatchObject({
    shelfId: target.shelf.id,
    category: organized.category,
    tags: organized.tags,
  });
});
