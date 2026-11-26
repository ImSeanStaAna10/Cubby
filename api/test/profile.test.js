import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { createApp } from "../dist/app.js";
import { createPrisma } from "../dist/database/prisma.js";
import { RequestError } from "../dist/middleware/errors.js";

const firstToken = "fixture.first.signature";
const secondToken = "fixture.second.signature";
const maxSize = 5 * 1024 * 1024;

async function startProfileFixture(onTestFinished, transactionFails = false) {
  expect(
    process.env.TEST_DATABASE_URL,
    "Set TEST_DATABASE_URL to a migrated disposable database.",
  ).toBeTruthy();
  const prisma = createPrisma(process.env.TEST_DATABASE_URL);
  const first = { id: randomUUID(), email: "first@example.test" };
  const second = { id: randomUUID(), email: "second@example.test" };
  const users = new Map([
    [firstToken, first],
    [secondToken, second],
  ]);
  const files = new Map();
  const storage = {
    upload: vi.fn(async (path, bytes) => {
      files.set(path, bytes);
    }),
    sign: vi.fn(async (path) => "https://storage.example.test/" + path),
    remove: vi.fn(async (path) => {
      files.delete(path);
    }),
  };

  onTestFinished(async () => {
    try {
      await prisma.appUser.deleteMany({
        where: { id: { in: [first.id, second.id] } },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  const database = transactionFails
    ? {
        appUser: prisma.appUser,
        $transaction: async () => {
          throw new Error("Fixture database transaction failed.");
        },
      }
    : prisma;

  const server = createServer(
    createApp(
      database,
      async (token) => {
        const user = users.get(token);
        return user
          ? { outcome: "authenticated", user }
          : { outcome: "unauthenticated" };
      },
      (token) => {
        const owner = users.get(token);
        return Object.fromEntries(
          Object.entries(storage).map(([operation, callback]) => [
            operation,
            async (path, ...args) => {
              expect(path.startsWith(owner.id + "/")).toBe(true);
              return callback(path, ...args);
            },
          ]),
        );
      },
    ),
  );

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port + "/api/profile";

  function request(method, token = firstToken, suffix = "", body, contentType) {
    const headers = token ? { Authorization: "Bearer " + token } : {};
    if (contentType) headers["Content-Type"] = contentType;
    return fetch(base + suffix, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(10000),
    });
  }

  return {
    first,
    second,
    storage,
    files,
    request,
    prisma,
    saveName: (body, token) =>
      request("PATCH", token, "", JSON.stringify(body), "application/json"),
    upload: (form, token) => request("PUT", token, "/avatar", form),
  };
}

function avatarForm(bytes, type = "image/png", field = "avatar") {
  const form = new FormData();
  form.set(field, new Blob([bytes], { type }), "avatar");
  return form;
}

function imageFixture(format) {
  return sharp({
    create: { width: 640, height: 480, channels: 3, background: "#f4c981" },
  })
    .toFormat(format)
    .toBuffer();
}

test("all profile routes require a valid bearer token before handling their bodies", async ({
  onTestFinished,
}) => {
  const { request, storage } = await startProfileFixture(onTestFinished);
  for (const [method, path] of [
    ["GET", ""],
    ["PATCH", ""],
    ["PUT", "/avatar"],
    ["DELETE", "/avatar"],
  ]) {
    const response = await request(method, "", path);
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
    expect(response.headers.get("cache-control")).toBe("no-store");
    await response.json();
  }
  expect(storage.upload).not.toHaveBeenCalled();
});

test("reads defaults and saves or clears only the verified account's profile", async ({
  onTestFinished,
}) => {
  const { first, prisma, request, saveName } =
    await startProfileFixture(onTestFinished);
  expect(await (await request("GET")).json()).toStrictEqual({
    displayName: null,
    avatarUrl: null,
  });
  expect(
    await prisma.appUser.findUnique({ where: { id: first.id } }),
  ).toBeNull();

  const saved = await saveName({ displayName: "  Sean  " });
  expect(saved.status).toBe(200);
  expect(await saved.json()).toStrictEqual({ displayName: "Sean" });
  expect(await (await request("GET")).json()).toStrictEqual({
    displayName: "Sean",
    avatarUrl: null,
  });
  expect(await (await request("GET", secondToken)).json()).toStrictEqual({
    displayName: null,
    avatarUrl: null,
  });

  for (const body of [
    { displayName: "" },
    { displayName: "a".repeat(51) },
    { displayName: 42 },
    { displayName: "Imposter", id: first.id },
    { avatarPath: first.id + "/avatar.webp" },
  ]) {
    const rejected = await saveName(body, secondToken);
    expect(rejected.status).toBe(400);
    await rejected.json();
  }
  expect(
    (
      await request(
        "PATCH",
        firstToken,
        "",
        '{"displayName":',
        "application/json",
      )
    ).status,
  ).toBe(400);
  expect(
    (await saveName({ displayName: "Other user" }, secondToken)).status,
  ).toBe(200);
  expect((await (await request("GET")).json()).displayName).toBe("Sean");

  expect(await (await saveName({ displayName: null })).json()).toStrictEqual({
    displayName: null,
  });
  expect((await (await request("GET", secondToken)).json()).displayName).toBe(
    "Other user",
  );
});

test("validates, normalizes, replaces, and removes only the owner's avatar", async ({
  onTestFinished,
}) => {
  const { first, second, files, request, saveName, upload } =
    await startProfileFixture(onTestFinished);
  await saveName({ displayName: "Sean" });
  let latest;
  for (const format of ["jpeg", "png", "webp"]) {
    const response = await upload(
      avatarForm(await imageFixture(format), "image/" + format),
    );
    expect(response.status).toBe(200);
    const { avatarUrl } = await response.json();
    latest = new URL(avatarUrl).pathname.slice(1);
    expect(latest).toMatch(new RegExp("^" + first.id + "/[a-f0-9-]+\\.webp$"));
    expect([...files.keys()]).toEqual([latest]);
    expect(await sharp(files.get(latest)).metadata()).toMatchObject({
      format: "webp",
      width: 512,
    });
  }

  const otherUpload = await upload(
    avatarForm(await imageFixture("png")),
    secondToken,
  );
  expect(otherUpload.status).toBe(200);
  const otherUrl = (await otherUpload.json()).avatarUrl;
  expect(otherUrl).toContain(second.id + "/");
  expect((await (await request("GET", secondToken)).json()).avatarUrl).toBe(
    otherUrl,
  );
  expect(await (await request("GET")).json()).toStrictEqual({
    displayName: "Sean",
    avatarUrl: "https://storage.example.test/" + latest,
  });

  expect((await request("DELETE", firstToken, "/avatar")).status).toBe(204);
  expect((await request("DELETE", firstToken, "/avatar")).status).toBe(204);
  expect(await (await request("GET")).json()).toStrictEqual({
    displayName: "Sean",
    avatarUrl: null,
  });
  expect([...files.keys()]).toEqual([new URL(otherUrl).pathname.slice(1)]);
});

test("rejects invalid multipart fields, unsupported files, corrupt images, and oversized uploads", async ({
  onTestFinished,
}) => {
  const { first, storage, upload } = await startProfileFixture(onTestFinished);
  const valid = await imageFixture("png");
  const withPath = avatarForm(valid);
  withPath.append("path", first.id + "/injected.webp");
  for (const [form, status] of [
    [new FormData(), 400],
    [withPath, 400],
    [avatarForm(valid, "image/png", "other"), 400],
    [avatarForm(valid, "image/gif"), 415],
    [avatarForm(valid, "image/jpeg"), 415],
    [avatarForm(valid.subarray(0, 16)), 415],
    [avatarForm(Buffer.alloc(maxSize + 1)), 413],
  ]) {
    const response = await upload(form);
    expect(response.status).toBe(status);
    expect(typeof (await response.json()).error.message).toBe("string");
  }
  expect(storage.upload).not.toHaveBeenCalled();
});

test("preserves the previous avatar when storage upload or signing fails", async ({
  onTestFinished,
}) => {
  const { files, request, storage, upload } =
    await startProfileFixture(onTestFinished);
  const bytes = await imageFixture("png");
  const previous = await (await upload(avatarForm(bytes))).json();
  const expectedPath = new URL(previous.avatarUrl).pathname.slice(1);

  for (const operation of [storage.upload, storage.sign]) {
    operation.mockRejectedValueOnce(
      new RequestError(503, "Avatar storage is unavailable."),
    );
    const failed = await upload(avatarForm(bytes));
    expect(failed.status).toBe(503);
    await failed.json();
    expect([...files.keys()]).toEqual([expectedPath]);
    expect((await (await request("GET")).json()).avatarUrl).toBe(
      previous.avatarUrl,
    );
  }
});

test("cleans up a newly uploaded avatar when the database write fails", async ({
  onTestFinished,
}) => {
  const { files, storage, upload } = await startProfileFixture(
    onTestFinished,
    true,
  );
  const response = await upload(avatarForm(await imageFixture("png")));
  expect(response.status).toBe(500);
  expect(await response.json()).toStrictEqual({
    error: { message: "Internal server error." },
  });
  expect(storage.remove).toHaveBeenCalledOnce();
  expect(files.size).toBe(0);
});

test("serializes concurrent avatar replacements and keeps the final file", async ({
  onTestFinished,
}) => {
  const { files, request, upload } = await startProfileFixture(onTestFinished);
  const bytes = await imageFixture("png");
  const results = await Promise.all(
    Array.from({ length: 3 }, () => upload(avatarForm(bytes))),
  );
  for (const response of results) {
    expect(response.status).toBe(200);
    await response.json();
  }
  const { avatarUrl } = await (await request("GET")).json();
  expect([...files.keys()]).toEqual([new URL(avatarUrl).pathname.slice(1)]);
});
