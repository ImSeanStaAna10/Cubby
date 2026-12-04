import { once } from "node:events";
import { createServer } from "node:http";
import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { createApp } from "../dist/app.js";
import { createCubbyPlanner } from "../dist/modules/cubby/cubby-plan.js";

const config = { origin: "http://127.0.0.1:8001", token: "test-service-token" };
const movePlan = {
  action: "move",
  entryType: "bookmark",
  entryQuery: "Wood%_work",
  cabinet: "Workshop",
  shelf: "Ideas",
  title: null,
  description: null,
  category: null,
  tags: [],
  quantity: null,
  condition: null,
  kind: null,
  watchStatus: null,
  question: null,
};

async function fixture(onTestFinished, upstream) {
  const entry = vi.fn(async () => []);
  const shelf = vi.fn(async () => []);
  const service = createApp(
    { entry: { findMany: entry }, shelf: { findMany: shelf } },
    async () => ({
      outcome: "authenticated",
      user: { id: "signed-in-owner", email: "owner@example.test" },
    }),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    createCubbyPlanner(config, upstream),
  );
  const server = createServer(service);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));
  function request(body, signedIn = true) {
    return fetch(`http://127.0.0.1:${server.address().port}/api/cubby/plan`, {
      method: "POST",
      headers: signedIn
        ? { Authorization: "Bearer fixture.session.token" }
        : {},
      body,
    });
  }
  return { request, entry, shelf };
}

function form(message, file) {
  const body = new FormData();
  if (message !== undefined) body.set("message", message);
  if (file) body.set("image", file, "sample.png");
  return body;
}

test("sends only the command and resolves entry and shelf matches within the caller's active cabinets", async ({
  onTestFinished,
}) => {
  const upstream = vi.fn(async (url, options) => {
    expect(url.href).toEqual(config.origin + "/plan");
    expect(options.headers.Authorization).toBe(`Bearer ${config.token}`);
    expect(JSON.parse(options.body)).toEqual({
      message: "Ilipat ito sa Workshop Ideas",
      image: null,
    });
    return Response.json({ plan: movePlan });
  });
  const { request, entry, shelf } = await fixture(onTestFinished, upstream);
  const response = await request(form("Ilipat ito sa Workshop Ideas"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    plan: { ...movePlan, url: null },
    entries: [],
    shelves: [],
  });
  expect(entry.mock.calls[0][0].where).toMatchObject({
    trashedAt: null,
    shelf: { cabinet: { ownerId: "signed-in-owner", trashedAt: null } },
    OR: [{ title: { contains: "Wood\\%\\_work", mode: "insensitive" } }],
  });
  expect(shelf.mock.calls[0][0].where).toMatchObject({
    cabinet: { ownerId: "signed-in-owner", trashedAt: null },
  });
});

test("normalizes attached images and derives links from the submitted text", async ({
  onTestFinished,
}) => {
  const upstream = vi.fn(async (_url, options) => {
    const { image } = JSON.parse(options.body);
    expect((await sharp(Buffer.from(image, "base64")).metadata()).format).toBe(
      "webp",
    );
    return Response.json({ plan: { ...movePlan, action: "draft" } });
  });
  const { request, entry } = await fixture(onTestFinished, upstream);
  const png = await sharp({
    create: {
      width: 20,
      height: 20,
      channels: 3,
      background: "orange",
    },
  })
    .png()
    .toBuffer();
  const response = await request(
    form(
      "Save https://example.test/notes",
      new Blob([png], { type: "image/png" }),
    ),
  );
  expect(response.status).toBe(200);
  expect((await response.json()).plan.url).toBe("https://example.test/notes");
  expect(entry).not.toHaveBeenCalled();
});

test("rejects invalid or unauthenticated requests before the provider and rejects unsafe or failed plans", async ({
  onTestFinished,
}) => {
  const upstream = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ plan: { ...movePlan, action: "purge" } }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 504 }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  const { request, entry, shelf } = await fixture(onTestFinished, upstream);
  expect((await request(form("Test"), false)).status).toBe(401);
  expect((await request(form())).status).toBe(400);
  expect((await request(form("x".repeat(2001)))).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  expect((await request(form("Test"))).status).toBe(502);
  expect((await request(form("Test"))).status).toBe(504);
  const rateLimit = await request(form("Test"));
  expect(rateLimit.status).toBe(429);
  expect((await rateLimit.json()).error.message).toMatch(
    /usage limit.*cabinet directly/,
  );
  expect(entry).not.toHaveBeenCalled();
  expect(shelf).not.toHaveBeenCalled();
});
