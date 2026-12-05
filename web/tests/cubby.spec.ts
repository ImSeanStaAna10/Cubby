import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { CubbyPlan } from "../src/cubby/cubby-api";
import { mockAuth, submitLogin } from "./auth-fixture";

const cabinet = {
  id: "fixture-workshop",
  name: "Workshop",
  icon: "book",
  color: "#eb843d",
  finish: "painted",
  stickers: [],
  trashedAt: null,
};
const reference = { id: "fixture-reference", name: "Reference", cabinet };
const ideas = { id: "fixture-ideas", name: "Ideas", cabinet };
const bookmark = {
  id: "fixture-bookmark",
  title: "Woodworking",
  type: "bookmark",
  shelf: reference,
};
const emptyPlan: CubbyPlan = {
  action: "clarify",
  entryType: null,
  entryQuery: null,
  cabinet: null,
  shelf: null,
  title: null,
  description: null,
  category: null,
  tags: [],
  quantity: null,
  condition: null,
  kind: null,
  watchStatus: null,
  question: null,
  url: null,
};

async function openChat(page: Page) {
  const { jwt } = await mockAuth(page);
  await page.goto("/login");
  const launcher = page.getByRole("button", { name: "Open Cubby Bot" });
  await expect(launcher).toHaveCount(0);
  await submitLogin(page);
  await launcher.click();
  const chat = page.getByRole("dialog", { name: "Cubby Bot" });
  await expect(chat.getByLabel("Message Cubby")).toBeFocused();
  return { chat, launcher, jwt };
}

test("opens with keyboard focus, drafts a dropped link, and saves only after review", async ({
  page,
}, testInfo) => {
  const { chat, launcher, jwt } = await openChat(page);
  const saved: unknown[] = [];
  await page.route("**/api/cubby/plan", async (route) => {
    expect(route.request().headers().authorization).toBe(`Bearer ${jwt}`);
    expect(route.request().postData()).toContain(
      "https://example.test/project",
    );
    await route.fulfill({
      json: {
        plan: {
          ...emptyPlan,
          action: "draft",
          entryType: "bookmark",
          title: "Project reference",
          url: "https://example.test/project",
          tags: ["reference"],
        },
        entries: [],
        shelves: [ideas],
      },
    });
  });
  await page.route("**/api/entries", async (route) => {
    expect(route.request().method()).toBe("POST");
    saved.push(route.request().postDataJSON());
    if (saved.length === 1) {
      await route.fulfill({
        status: 503,
        json: { error: { message: "The shelf couldn’t save the entry." } },
      });
    } else {
      await route.fulfill({ status: 201, json: {} });
    }
  });

  const data = await page.evaluateHandle(() => {
    const drag = new DataTransfer();
    drag.setData("text/plain", "https://example.test/project");
    return drag;
  });
  await chat.dispatchEvent("drop", { dataTransfer: data });
  await data.dispose();
  await expect(chat.getByLabel("Message Cubby")).toHaveValue(
    "https://example.test/project",
  );
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(
    chat.getByRole("heading", { name: "Review your draft" }),
  ).toBeVisible();
  expect(saved).toHaveLength(0);
  await chat.getByLabel("Title", { exact: true }).fill("Project setup");
  await chat.getByRole("button", { name: "Save entry" }).click();
  await expect(chat.getByRole("alert")).toHaveText(
    "The shelf couldn’t save the entry.",
  );
  await expect(chat.getByLabel("Title", { exact: true })).toHaveValue(
    "Project setup",
  );
  await chat.getByRole("button", { name: "Save entry" }).click();
  await expect(chat.getByRole("status")).toHaveText(
    "Saved “Project setup” to Ideas.",
  );
  expect(saved).toHaveLength(2);
  expect(saved[1]).toMatchObject({
    type: "bookmark",
    shelfId: ideas.id,
    title: "Project setup",
    url: "https://example.test/project",
    classification: { category: null, tags: ["reference"] },
  });
  await page.screenshot({
    path: testInfo.outputPath("cubby-chat-desktop.png"),
  });
  await page.keyboard.press("Escape");
  await expect(chat).not.toBeVisible();
  await expect(launcher).toBeFocused();
  await launcher.press("Enter");
  await expect(chat.getByLabel("Message Cubby")).toBeFocused();
});

test("fits a narrow dark screen, accepts an image drop, and waits for an entry choice before moving", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const { chat, launcher } = await openChat(page);
  const duplicate = { ...bookmark, id: "fixture-duplicate", shelf: ideas };
  const moved: unknown[] = [];
  await page.route("**/api/cubby/plan", async (route) => {
    expect(
      route
        .request()
        .postDataBuffer()
        ?.includes(Buffer.from("sample-inventory.png")),
    ).toBe(true);
    await route.fulfill({
      json: {
        plan: {
          ...emptyPlan,
          action: "move",
          entryType: "bookmark",
          entryQuery: "Woodworking",
        },
        entries: [bookmark, duplicate],
        shelves: [ideas],
      },
    });
  });
  await page.route(`**/api/entries/${bookmark.id}/move`, async (route) => {
    moved.push(route.request().postDataJSON());
    await route.fulfill({ json: {} });
  });
  const image = await readFile(
    new URL("../src/assets/cubby-logo.png", import.meta.url),
  );
  const data = await page.evaluateHandle((base64) => {
    const drag = new DataTransfer();
    drag.items.add(
      new File(
        [Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0))],
        "sample-inventory.png",
        {
          type: "image/png",
        },
      ),
    );
    return drag;
  }, image.toString("base64"));
  await chat.dispatchEvent("dragenter", { dataTransfer: data });
  await expect(chat.getByText("Drop it here for Cubby")).toBeVisible();
  await chat.dispatchEvent("drop", { dataTransfer: data });
  await data.dispose();
  await expect(chat.getByText("sample-inventory.png")).toBeVisible();
  await chat
    .getByLabel("Message Cubby")
    .fill("Ilipat ang Woodworking sa Ideas.");
  const rectangle = await chat.boundingBox();
  expect(rectangle?.width).toBeLessThanOrEqual(320);
  expect(
    await chat.evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.screenshot({ path: testInfo.outputPath("cubby-chat-mobile.png") });
  await chat.getByRole("button", { name: "Send" }).click();
  await expect(chat.getByRole("heading", { name: "Move entry" })).toBeVisible();
  await expect(
    chat.getByRole("button", { name: "Confirm · Move entry" }),
  ).toHaveCount(0);
  expect(moved).toHaveLength(0);
  await chat
    .getByRole("combobox", { name: "Entry", exact: true })
    .selectOption(bookmark.id);
  await chat.getByRole("button", { name: "Confirm · Move entry" }).click();
  await expect(chat.getByRole("status")).toHaveText(
    "Moved “Woodworking” to Ideas.",
  );
  expect(moved).toEqual([{ shelfId: ideas.id }]);

  await page.keyboard.press("Escape");
  await expect(launcher).toBeFocused();
  const mascot = launcher.locator("img");
  await expect(mascot).toHaveJSProperty("naturalWidth", 96);
  await expect(mascot).toHaveCSS("animation-name", "none");
  const buttonBounds = await launcher.boundingBox();
  const navBounds = await page
    .getByRole("navigation", { name: "Main navigation" })
    .boundingBox();
  if (!buttonBounds || !navBounds)
    throw new Error(
      "Expected the floating mascot and navigation to be visible.",
    );
  expect(buttonBounds.height).toBeGreaterThanOrEqual(44);
  expect(navBounds.x + navBounds.width).toBeLessThan(buttonBounds.x);
});

test("shows found entries with their location and opens the matching shelf", async ({
  page,
}) => {
  const { chat } = await openChat(page);
  await page.route("**/api/cubby/plan", (route) =>
    route.fulfill({
      json: {
        plan: { ...emptyPlan, action: "find", entryQuery: "Woodworking" },
        entries: [bookmark],
        shelves: [],
      },
    }),
  );
  await page.route(`**/api/cabinets/${cabinet.id}`, (route) =>
    route.fulfill({ json: cabinet }),
  );
  await page.route(`**/api/cabinets/${cabinet.id}/shelves`, (route) =>
    route.fulfill({
      json: [
        {
          id: reference.id,
          name: reference.name,
          cabinetId: cabinet.id,
          position: 0,
        },
      ],
    }),
  );
  await page.route(`**/api/cabinets/${cabinet.id}/photo`, (route) =>
    route.fulfill({ json: { photoUrl: null } }),
  );
  await page.route(`**/api/shelves/${reference.id}/objects`, (route) =>
    route.fulfill({
      json: [
        {
          id: bookmark.id,
          title: bookmark.title,
          type: bookmark.type,
          shelfId: reference.id,
        },
      ],
    }),
  );
  await page.route(/\/api\/entries\?/, (route) =>
    route.fulfill({ json: { items: [], nextOffset: null } }),
  );
  await chat.getByLabel("Message Cubby").fill("Hanapin ang Woodworking.");
  await chat.getByRole("button", { name: "Send" }).click();
  const result = chat.getByRole("link", {
    name: /Woodworking.*Workshop.*Reference/,
  });
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(
    /shelf=fixture-reference&entry=fixture-bookmark/,
  );
  await expect(chat).not.toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Reference", exact: true }),
  ).toBeVisible();
});
