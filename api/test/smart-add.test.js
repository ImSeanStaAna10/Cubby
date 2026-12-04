import { once } from "node:events";
import { createServer } from "node:http";
import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { createApp } from "../dist/app.js";
import { readEnvironment } from "../dist/config/env.js";
import { createImageAnalyzer } from "../dist/modules/entries/smart-add.service.js";

const token = "confirmed.owner.token";
const config = {
  origin: "http://127.0.0.1:8001",
  token: "fixture_token_only_not_a_real_secret",
};
const png = await sharp({
  create: { width: 24, height: 16, channels: 3, background: "orange" },
})
  .png()
  .toBuffer();

async function fixture(onTestFinished, upstream, enabled = true) {
  const db = new Proxy(
    {},
    {
      get() {
        throw new Error("Analysis must not access PostgreSQL.");
      },
    },
  );
  const storage = () => {
    throw new Error("Analysis must not access Storage.");
  };
  const server = createServer(
    createApp(
      db,
      async () => ({
        outcome: "authenticated",
        user: { id: "owner", email: "owner@example.test" },
      }),
      undefined,
      undefined,
      undefined,
      storage,
      createImageAnalyzer(enabled ? config : undefined, upstream),
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => new Promise((resolve) => server.close(resolve)));

  return (body, authenticated = true) =>
    fetch(
      "http://127.0.0.1:" +
        server.address().port +
        "/api/entries/image/analyze",
      {
        method: "POST",
        headers: authenticated ? { Authorization: "Bearer " + token } : {},
        body,
      },
    );
}

function upload(bytes = png, type = "image/png") {
  const form = new FormData();
  form.set("image", new Blob([bytes], { type }), "selected-image");
  return form;
}

test("normalizes an authenticated upload and returns suggestions without a write", async ({
  onTestFinished,
}) => {
  const suggestions = {
    title: "Shelf sketch",
    extractedText: "Cut list",
    category: "Projects",
    tags: ["Wood"],
    summary: "A diagram.",
  };
  const upstream = vi.fn(async (url, options) => {
    expect(url.href).toBe(config.origin + "/analyze");
    expect(options.headers).toEqual({
      Authorization: "Bearer " + config.token,
      "Content-Type": "image/webp",
    });
    expect((await sharp(options.body).metadata()).format).toBe("webp");
    return Response.json({ suggestions });
  });
  const request = await fixture(onTestFinished, upstream);
  const response = await request(upload());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ suggestions });
  expect(upstream).toHaveBeenCalledTimes(1);
});

test("rejects missing auth, missing files, unreadable data, and oversize uploads before analysis", async ({
  onTestFinished,
}) => {
  const upstream = vi.fn();
  const request = await fixture(onTestFinished, upstream);
  expect((await request(upload(), false)).status).toBe(401);
  expect((await request(new FormData())).status).toBe(400);
  expect((await request(upload(png.subarray(0, 8)))).status).toBe(415);
  expect(
    (await request(upload(Buffer.alloc(5 * 1024 * 1024 + 1)))).status,
  ).toBe(413);
  expect(upstream).not.toHaveBeenCalled();
});

test("returns stable fallback responses for empty, invalid, unavailable, and timed-out analysis", async ({
  onTestFinished,
}) => {
  const upstream = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ suggestions: null }))
    .mockResolvedValueOnce(Response.json({ suggestions: { tags: ["x"] } }))
    .mockResolvedValueOnce(new Response(null, { status: 504 }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockRejectedValueOnce(new Error("Private upstream failure"));
  const request = await fixture(onTestFinished, upstream);
  expect(await (await request(upload())).json()).toEqual({ suggestions: null });
  expect((await request(upload())).status).toBe(502);
  const timeout = await request(upload());
  expect(timeout.status).toBe(504);
  expect((await timeout.json()).error.message).toMatch(/save manually/);
  const rateLimit = await request(upload());
  expect(rateLimit.status).toBe(429);
  expect((await rateLimit.json()).error.message).toMatch(
    /usage limit.*save manually/,
  );
  const network = await request(upload());
  expect(network.status).toBe(502);
  expect(await network.text()).not.toContain("Private upstream failure");

  const disabled = await fixture(onTestFinished, vi.fn(), false);
  expect((await disabled(upload())).status).toBe(503);
});

test("accepts optional paired settings and restricts plain HTTP to loopback", () => {
  const env = { DATABASE_URL: "postgresql://127.0.0.1/cubby_test" };
  expect(
    readEnvironment({
      ...env,
      SMART_ADD_ORIGIN: config.origin,
      SMART_ADD_TOKEN: config.token,
    }).smartAdd,
  ).toEqual(config);
  expect(
    readEnvironment({
      ...env,
      SMART_ADD_ORIGIN: "https://cubby-smart-add.example.test",
      SMART_ADD_TOKEN: config.token,
      SMART_ADD_TIMEOUT_MS: "100000",
    }).smartAdd?.timeoutMs,
  ).toBe(100000);
  expect(() =>
    readEnvironment({
      ...env,
      SMART_ADD_ORIGIN: config.origin,
      SMART_ADD_TOKEN: config.token,
      SMART_ADD_TIMEOUT_MS: "100001",
    }),
  ).toThrow(/SMART_ADD_TIMEOUT_MS/);
  expect(() =>
    readEnvironment({ ...env, SMART_ADD_ORIGIN: config.origin }),
  ).toThrow(/set together/);
  expect(() =>
    readEnvironment({
      ...env,
      SMART_ADD_ORIGIN: "http://example.test",
      SMART_ADD_TOKEN: config.token,
    }),
  ).toThrow(/HTTPS origin/);
  expect(() =>
    readEnvironment({
      ...env,
      SMART_ADD_ORIGIN: config.origin,
      SMART_ADD_TOKEN: "short",
    }),
  ).toThrow(/URL-safe token/);
});
