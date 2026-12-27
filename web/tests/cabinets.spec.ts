import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import type {
  Cabinet,
  CabinetFields,
  Shelf,
} from "../src/cabinets/cabinets-api";
import { readShelfLink } from "../src/cabinets/shelf-link";
import type {
  Bookmark,
  Entry,
  EntryLabel,
  ImageEntry,
  Movie,
  Note,
  PhysicalItem,
} from "../src/entries/entries-api";
import { mockAuth, submitLogin } from "./auth-fixture";

const fixturePhoto = new URL(
  "../src/assets/cubby-cabinet.webp",
  import.meta.url,
);
const fixturePhotoOrigin = "https://cubby-cabinet-photos.test";
const automaticPoster = `${fixturePhotoOrigin}/automatic.webp`;
const manualPoster = `${fixturePhotoOrigin}/manual.webp`;

async function cabinetFixture(
  page: Page,
  options: {
    failNextPageOnce?: boolean;
    failCreateOnce?: boolean;
    failRestoreOnce?: boolean;
    failBookmarkSaveOnce?: boolean;
    failNoteSaveOnce?: boolean;
    failPhysicalItemSaveOnce?: boolean;
    failImageSaveOnce?: boolean;
    expectedImageName?: string;
    seedShelf?: (shelf: Shelf) => Entry[];
    seedCabinets?: Record<string, string[]>;
  } = {},
) {
  const { jwt } = await mockAuth(page);
  const cabinets = new Map<string, Cabinet>();
  const shelves = new Map<string, Shelf>();
  const photos = new Map<string, string>();
  const entries = new Map<string, Entry>();
  const categories = new Map<string, EntryLabel>();
  const tags = new Map<string, EntryLabel>();
  function labelFor(name: string, labels: Map<string, EntryLabel>) {
    const key = name.trim().toLowerCase();
    const label = labels.get(key) ?? { id: randomUUID(), name: name.trim() };
    labels.set(key, label);
    return label;
  }
  const timestamps = {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  for (const [name, shelfNames] of Object.entries(options.seedCabinets ?? {})) {
    const cabinet: Cabinet = {
      id: randomUUID(),
      name,
      color: "#eb843d",
      icon: "archive",
      finish: "painted",
      stickers: [],
      trashedAt: null,
      ...timestamps,
    };
    cabinets.set(cabinet.id, cabinet);
    shelfNames.forEach((shelfName, position) => {
      const shelf = {
        id: randomUUID(),
        cabinetId: cabinet.id,
        name: shelfName,
        position,
        ...timestamps,
      };
      shelves.set(shelf.id, shelf);
      for (const entry of options.seedShelf?.(shelf) ?? [])
        entries.set(entry.id, entry);
    });
  }
  const listShelves = (cabinetId: string) =>
    [...shelves.values()]
      .filter((shelf) => shelf.cabinetId === cabinetId)
      .sort((first, second) => first.position - second.position);
  const isActiveShelf = (id: string) => {
    const shelf = shelves.get(id);
    return Boolean(shelf && cabinets.get(shelf.cabinetId)?.trashedAt === null);
  };

  await page.route(/\/api\/entries(?:[/?]|$)/, async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe(`Bearer ${jwt}`);
    const url = new URL(request.url());
    const [, , , id, trashId, action] = url.pathname.split("/");
    const method = request.method();
    const notFound = () =>
      route.fulfill({
        status: 404,
        json: { error: { message: "Not found." } },
      });

    if (id === "classification" && method === "GET") {
      return route.fulfill({
        json: {
          categories: [...categories.values()],
          tags: [...tags.values()],
        },
      });
    }
    if (id === "movie-preview" && method === "POST") {
      const { sourceUrl } = request.postDataJSON();
      return route.fulfill({
        json: {
          posterUrl: sourceUrl.endsWith("/with-poster")
            ? automaticPoster
            : null,
        },
      });
    }
    if (id === "image" && method === "POST") {
      const payload = request.postDataBuffer();
      expect(payload).toBeTruthy();
      const form = await new Request(request.url(), {
        method,
        headers: request.headers(),
        body: Uint8Array.from(payload!),
      }).formData();
      const shelfId = String(form.get("shelfId"));
      if (!isActiveShelf(shelfId)) return notFound();
      expect(form.get("image")).toMatchObject({
        name: options.expectedImageName ?? "reference.webp",
        type: "image/webp",
      });
      if (options.failImageSaveOnce) {
        options.failImageSaveOnce = false;
        return route.fulfill({
          status: 503,
          json: {
            error: { message: "Image storage is unavailable. Try again." },
          },
        });
      }
      const classification = JSON.parse(
        String(form.get("classification") ?? "{}"),
      ) as { category?: string; tags?: string[] };
      const record: ImageEntry = {
        id: randomUUID(),
        shelfId,
        type: "image",
        title: String(form.get("title")),
        description: form.has("description")
          ? String(form.get("description"))
          : null,
        width: 640,
        height: 480,
        sizeBytes: payload!.length,
        purgePending: false,
        category: classification.category
          ? labelFor(classification.category, categories)
          : null,
        tags: classification.tags?.map((tag) => labelFor(tag, tags)),
        trashedAt: null,
        ...timestamps,
      };
      entries.set(record.id, record);
      return route.fulfill({ status: 201, json: record });
    }
    if (!id && method === "POST") {
      const fields = request.postDataJSON();
      expect(["bookmark", "note", "movie", "physical_item"]).toContain(
        fields.type,
      );
      if (!isActiveShelf(fields.shelfId)) return notFound();
      if (fields.type === "movie" || fields.type === "physical_item") {
        if (
          fields.type === "physical_item" &&
          options.failPhysicalItemSaveOnce
        ) {
          options.failPhysicalItemSaveOnce = false;
          return route.fulfill({
            status: 400,
            json: {
              error: {
                field: "condition",
                message: "Review the condition and retry.",
              },
            },
          });
        }
        const record: Movie | PhysicalItem = {
          ...fields,
          id: randomUUID(),
          trashedAt: null,
          ...timestamps,
        };
        entries.set(record.id, record);
        return route.fulfill({ status: 201, json: record });
      }
      if (fields.type === "note") {
        expect(fields.url).toBeUndefined();
        expect(typeof fields.description).toBe("string");
        if (options.failNoteSaveOnce) {
          options.failNoteSaveOnce = false;
          return route.fulfill({
            status: 400,
            json: {
              error: {
                field: "description",
                message: "Review the note body and try again.",
              },
            },
          });
        }
        const record: Note = {
          id: randomUUID(),
          shelfId: fields.shelfId,
          type: "note",
          title: fields.title.trim(),
          description: fields.description,
          trashedAt: null,
          ...timestamps,
        };
        entries.set(record.id, record);
        return route.fulfill({ status: 201, json: record });
      }
      if (options.failBookmarkSaveOnce) {
        options.failBookmarkSaveOnce = false;
        return route.fulfill({
          status: 400,
          json: { error: { field: "url", message: "Choose another URL." } },
        });
      }
      const target = new URL(fields.url);
      const record: Bookmark = {
        id: randomUUID(),
        shelfId: fields.shelfId,
        type: "bookmark",
        title: fields.title.trim(),
        description: fields.description?.trim() || null,
        url: target.href,
        hostname: target.hostname,
        trashedAt: null,
        ...timestamps,
      };
      entries.set(record.id, record);
      return route.fulfill({ status: 201, json: record });
    }

    if (!id || (id === "trash" && !trashId)) {
      expect(method).toBe("GET");
      const shelfId = url.searchParams.get("shelfId") ?? "";
      if (!id && !isActiveShelf(shelfId)) return notFound();
      const type = url.searchParams.get("type") ?? "bookmark";
      const categoryId = url.searchParams.get("categoryId");
      const tagId = url.searchParams.get("tagId");
      expect(["bookmark", "note", "movie", "physical_item", "image"]).toContain(
        type,
      );
      const items = [...entries.values()]
        .filter(
          (item) =>
            item.type === type &&
            (!categoryId || item.category?.id === categoryId) &&
            (!tagId || item.tags?.some(({ id }) => id === tagId)) &&
            (id === "trash"
              ? item.trashedAt !== null && isActiveShelf(item.shelfId)
              : item.trashedAt === null && item.shelfId === shelfId),
        )
        .reverse();
      const offset = Number(url.searchParams.get("offset") ?? "0");
      const limit = Number(url.searchParams.get("limit") ?? "30");
      return route.fulfill({
        json: {
          items: items.slice(offset, offset + limit),
          nextOffset: items.length > offset + limit ? offset + limit : null,
        },
      });
    }

    const record = entries.get(id === "trash" ? (trashId ?? "") : id);
    if (
      !record ||
      !isActiveShelf(record.shelfId) ||
      (record.trashedAt !== null) !== (id === "trash")
    )
      return notFound();
    if (id === "trash") {
      if (method === "POST" && action === "restore") {
        record.trashedAt = null;
        return route.fulfill({ json: record });
      }
      expect(method).toBe("DELETE");
      expect(url.searchParams.get("confirm")).toBe("true");
      entries.delete(record.id);
      return route.fulfill({ status: 204 });
    }
    if (trashId === "classification" && method === "PATCH") {
      const data: { category: string | null; tags: string[] } =
        request.postDataJSON();
      record.category = data.category
        ? labelFor(data.category, categories)
        : null;
      record.tags = data.tags.map((name) => labelFor(name, tags));
      return route.fulfill({ json: record });
    }
    if (trashId === "image" && method === "GET" && record.type === "image") {
      return route.fulfill({ json: { imageUrl: manualPoster } });
    }
    if (trashId === "move" && method === "POST") {
      const { shelfId } = request.postDataJSON();
      if (!isActiveShelf(shelfId)) return notFound();
      record.shelfId = shelfId;
      return route.fulfill({ json: record });
    }
    if (method === "DELETE") {
      record.trashedAt = new Date().toISOString();
      return route.fulfill({ status: 204 });
    }
    if (method === "PATCH") {
      if (record.type === "movie" || record.type === "physical_item") {
        Object.assign(record, request.postDataJSON(), {
          updatedAt: new Date().toISOString(),
        });
        return route.fulfill({ json: record });
      }
      const { title, description, url: nextUrl } = request.postDataJSON();
      if (title !== undefined) record.title = title.trim();
      if (description !== undefined)
        record.description =
          record.type === "note" ? description : description?.trim() || null;
      if (nextUrl !== undefined) {
        if (record.type !== "bookmark") throw new Error("Notes have no URL.");
        const target = new URL(nextUrl);
        record.url = target.href;
        record.hostname = target.hostname;
      }
      record.updatedAt = new Date().toISOString();
    }
    return route.fulfill({ json: record });
  });

  await page.route(`${fixturePhotoOrigin}/**`, async (route) =>
    route.fulfill({
      contentType: "image/webp",
      body: await readFile(fixturePhoto),
    }),
  );

  await page.route(/\/api\/(?:cabinets|shelves)(?:[/?]|$)/, async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe(`Bearer ${jwt}`);
    const url = new URL(request.url());
    const [, , resource, id, action, subAction] = url.pathname.split("/");
    const method = request.method();
    const fail = (status: number) =>
      route.fulfill({
        status,
        json: { error: { message: "Fixture unavailable." } },
      });

    if (resource === "shelves") {
      const shelf = shelves.get(id ?? "");
      if (!shelf || cabinets.get(shelf.cabinetId)?.trashedAt !== null)
        return fail(404);
      if (method === "GET" && action === "objects") {
        const active = [...entries.values()].filter(
          (entry) => entry.shelfId === shelf.id && entry.trashedAt === null,
        );
        const groups = [
          "bookmark",
          "note",
          "movie",
          "physical_item",
          "image",
        ].map((type) => active.filter((entry) => entry.type === type));
        const objects = [
          ...groups.flatMap((group) => group.slice(0, 1)),
          ...groups.flatMap((group) => group.slice(1)),
        ].slice(0, 4);
        return route.fulfill({
          json: objects.map(({ id, title, type, shelfId }) => ({
            id,
            title,
            type,
            shelfId,
          })),
        });
      }
      if (method === "PATCH") {
        shelf.name = request.postDataJSON().name;
        return route.fulfill({ json: shelf });
      }
      if ([...entries.values()].some(({ shelfId }) => shelfId === shelf.id)) {
        return route.fulfill({
          status: 409,
          json: { error: { message: "Only empty shelves can be deleted." } },
        });
      }
      shelves.delete(shelf.id);
      return route.fulfill({ status: 204 });
    }

    if (!id || (id === "trash" && !action)) {
      if (method === "POST") {
        if (options.failCreateOnce) {
          options.failCreateOnce = false;
          return fail(500);
        }
        const fields: CabinetFields = request.postDataJSON();
        const cabinet: Cabinet = {
          ...fields,
          finish: fields.finish ?? "painted",
          stickers: fields.stickers ?? [],
          id: randomUUID(),
          trashedAt: null,
          ...timestamps,
        };
        cabinets.set(cabinet.id, cabinet);
        return route.fulfill({ status: 201, json: cabinet });
      }
      const offset = Number(url.searchParams.get("offset") ?? "0");
      const limit = Number(url.searchParams.get("limit") ?? "30");
      if (!id && offset > 0 && options.failNextPageOnce) {
        options.failNextPageOnce = false;
        return fail(503);
      }
      const items = [...cabinets.values()].filter(({ trashedAt }) =>
        id === "trash" ? trashedAt !== null : trashedAt === null,
      );
      return route.fulfill({
        json: {
          items: items.slice(offset, offset + limit),
          nextOffset: items.length > offset + limit ? offset + limit : null,
        },
      });
    }

    if (id === "trash") {
      const cabinet = cabinets.get(action ?? "");
      if (!cabinet?.trashedAt) return fail(404);
      if (method === "POST" && subAction === "restore") {
        if (options.failRestoreOnce) {
          options.failRestoreOnce = false;
          return fail(500);
        }
        cabinet.trashedAt = null;
        return route.fulfill({ json: cabinet });
      }
      expect(method).toBe("DELETE");
      expect(url.searchParams.get("confirm")).toBe("true");
      cabinets.delete(cabinet.id);
      photos.delete(cabinet.id);
      for (const shelf of listShelves(cabinet.id)) {
        for (const entry of entries.values()) {
          if (entry.shelfId === shelf.id) entries.delete(entry.id);
        }
        shelves.delete(shelf.id);
      }
      return route.fulfill({ status: 204 });
    }

    const cabinet = cabinets.get(id);
    if (!cabinet || cabinet.trashedAt !== null) return fail(404);
    if (action === "photo") {
      if (method === "GET") {
        return route.fulfill({ json: { photoUrl: photos.get(id) ?? null } });
      }
      if (method === "DELETE") {
        photos.delete(id);
        return route.fulfill({ status: 204 });
      }
      expect(method).toBe("PUT");
      expect(request.headers()["content-type"]).toContain(
        "multipart/form-data",
      );
      expect(request.postData()).toContain('name="photo"');
      const photoUrl = `${fixturePhotoOrigin}/${id}/${randomUUID()}.webp?token=fixture`;
      photos.set(id, photoUrl);
      return route.fulfill({ json: { photoUrl } });
    }
    if (action === "shelves") {
      if (method === "GET") return route.fulfill({ json: listShelves(id) });
      if (method === "POST") {
        const previous = listShelves(id).at(-1);
        const shelf = {
          id: randomUUID(),
          cabinetId: id,
          name: request.postDataJSON().name,
          position: (previous?.position ?? -1) + 1,
          ...timestamps,
        };
        shelves.set(shelf.id, shelf);
        for (const entry of options.seedShelf?.(shelf) ?? []) {
          entries.set(entry.id, entry);
        }
        return route.fulfill({ status: 201, json: shelf });
      }
      expect(method).toBe("PUT");
      expect(subAction).toBe("order");
      const order: string[] = request.postDataJSON().shelfIds;
      expect([...order].sort()).toEqual(
        listShelves(id)
          .map((shelf) => shelf.id)
          .sort(),
      );
      order.forEach((shelfId, position) => {
        shelves.get(shelfId)!.position = position;
      });
      return route.fulfill({ json: listShelves(id) });
    }

    if (method === "PATCH") Object.assign(cabinet, request.postDataJSON());
    if (method === "DELETE") {
      cabinet.trashedAt = new Date().toISOString();
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: cabinet });
  });
}

async function login(page: Page) {
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Cabinet room", exact: true }),
  ).toBeVisible();
}

async function createShelfForEntry(
  page: Page,
  cabinetName: string,
  shelfName: string,
) {
  const createCabinet = page.getByRole("dialog", { name: "Create cabinet" });
  await page
    .getByRole("button", { name: "Create cabinet", exact: true })
    .click();
  await createCabinet
    .getByRole("textbox", { name: "Cabinet name" })
    .fill(cabinetName);
  await createCabinet
    .getByRole("button", { name: "Create cabinet", exact: true })
    .click();
  const cabinetLink = page.getByRole("link", {
    name: cabinetName,
    exact: true,
  });
  await cabinetLink.click();

  const openCabinet = page.getByRole("button", {
    name: "Open cabinet",
    exact: true,
  });
  await openCabinet.click();
  const addShelf = page.getByRole("dialog", { name: "Add shelf", exact: true });
  await page.getByRole("button", { name: "Add shelf", exact: true }).click();
  await addShelf.getByRole("textbox", { name: "Shelf name" }).fill(shelfName);
  await addShelf
    .getByRole("button", { name: "Add shelf", exact: true })
    .click();
  await expect(addShelf).toHaveCount(0);
  const shelfTrigger = page
    .locator('.cabinet-scene[data-variant="showcase"]')
    .getByRole("button", { name: `View shelf ${shelfName}`, exact: true });
  await shelfTrigger.click();
  return { cabinetLink, openCabinet, shelfTrigger };
}

/** Phones keep a shelf's actions in a menu. Wider screens always show them. */
async function openShelfOptions(page: Page, name: string) {
  const options = page.getByRole("button", {
    name: `Shelf options for ${name}`,
    exact: true,
  });
  if (
    (await options.count()) &&
    (await options.getAttribute("aria-expanded")) === "false"
  )
    await options.click();
}

async function addShelfEntry(shelf: Locator, type: string) {
  await shelf.getByText("Add Anything", { exact: true }).click();
  await shelf.getByRole("button", { name: type, exact: true }).click();
}

async function openEntryActions(page: Page, title: string) {
  await page.getByLabel(`Actions for ${title}`, { exact: true }).click();
}

async function pickEntryView(shelf: Locator, name: string) {
  await shelf.waitFor();
  const picker = shelf.getByRole("combobox", {
    name: "Entry type",
    exact: true,
  });
  if (await picker.isVisible()) {
    await picker.selectOption({ label: name });
    return;
  }
  await shelf
    .getByRole("group", { name: "Entry type", exact: true })
    .getByText(name, { exact: true })
    .click();
}

test("switches the cabinet display and keeps Trash reachable from the room dock", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await cabinetFixture(page);
  await login(page);
  await page
    .getByRole("button", { name: "Create cabinet", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Create cabinet" });
  await editor
    .getByRole("textbox", { name: "Cabinet name" })
    .fill("Study room");
  await editor.getByRole("button", { name: "Create cabinet" }).click();

  const display = page.getByRole("combobox", { name: "Cabinet display" });
  await expect(display).toHaveValue("room");
  await display.selectOption({ label: "List view" });
  await expect(display).toHaveValue("list");
  await expect(page.locator(".cabinet-gallery-wall")).toHaveAttribute(
    "data-view",
    "list",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.getByRole("link", { name: "Study room", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Study room", exact: true }),
  ).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Trash", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Trash", exact: true }),
  ).toBeVisible();
  await expect(
    navigation.getByRole("link", { name: "Trash", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("heading", { name: "Trash is empty" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("pages mobile cabinets and reuses cabinet and shelf requests on return", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cabinetFixture(page, {
    failNextPageOnce: true,
    seedCabinets: {
      "Cabinet 1": [],
      "Cabinet 2": [],
      "Cabinet 3": [],
      "Cabinet 4": [],
      "Cabinet 5": [],
      "Cabinet 6": [],
      "Cabinet 7": ["References", "Watch later", "Supplies"],
    },
    seedShelf: ({ id, name, createdAt, updatedAt }) => [
      {
        id: randomUUID(),
        shelfId: id,
        createdAt,
        updatedAt,
        trashedAt: null,
        type: "bookmark",
        title: name + " link",
        description: null,
        url: "https://example.org/",
        hostname: "example.org",
      },
    ],
  });
  const reads: URL[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/"))
      reads.push(url);
  });

  await login(page);
  const pages = page.getByRole("navigation", { name: "Cabinet pages" });
  const next = pages.getByRole("button", { name: "Next cabinet page" });
  const previous = pages.getByRole("button", { name: "Previous cabinet page" });
  const cards = page.locator(".cabinet-grid").getByRole("link");
  await expect(cards).toHaveCount(6);
  await next.click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not load the next page",
  );
  await expect(cards).toHaveCount(6);
  await next.press("Enter");
  await expect(pages.getByRole("status")).toHaveText("Page 2");
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(cards).toHaveCount(6);
  await next.click();
  const card = page.getByRole("link", { name: "Cabinet 7", exact: true });
  await expect(card).toBeVisible();

  const detailPath = "/api" + (await card.getAttribute("href"));
  let releaseDetail = () => {};
  const waitForDetail = new Promise<void>((resolve) => {
    releaseDetail = resolve;
  });
  await page.route(
    (url) => url.pathname === detailPath,
    async (route) => {
      await waitForDetail;
      await route.fallback();
    },
  );
  const detailResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === detailPath,
  );
  try {
    await card.click();
    await expect(
      page.getByRole("heading", { name: "Cabinet 7" }),
    ).toBeVisible();
    await expect(page.getByText("Loading cabinet…")).toHaveCount(0);
  } finally {
    releaseDetail();
  }
  await detailResponse;

  const open = page.getByRole("button", { name: "Open cabinet", exact: true });
  const wardrobe = page.locator('.cabinet-scene[data-variant="showcase"]');
  const compartment = page.getByRole("combobox", { name: "Show compartment" });
  const entryReads = () =>
    reads.filter((url) => url.pathname === "/api/entries");
  const objectReads = () =>
    reads.filter((url) =>
      /^\/api\/shelves\/[^/]+\/objects$/.test(url.pathname),
    );
  await open.click();
  await expect(
    wardrobe.getByRole("button", {
      name: "Find References link on this shelf",
    }),
  ).toBeVisible();
  expect(objectReads()).toHaveLength(1);
  expect(entryReads()).toHaveLength(0);
  await compartment.selectOption({ label: "3 / 3 · Supplies" });
  await wardrobe
    .getByRole("button", { name: "Find Supplies link on this shelf" })
    .click();
  const supplySheet = page.getByRole("dialog", {
    name: "Supplies",
    exact: true,
  });
  await expect(
    supplySheet.getByRole("combobox", { name: "Entry type" }),
  ).toHaveValue("bookmark");
  await expect.poll(() => entryReads().length).toBe(1);
  expect(objectReads()).toHaveLength(2);
  expect(new Set(objectReads().map((url) => url.pathname)).size).toBe(2);
  expect(
    reads.some((url) => url.pathname === "/api/entries/classification"),
  ).toBe(false);
  await supplySheet.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("link", { name: "Your cabinets", exact: true }).click();
  await expect(pages.getByRole("status")).toHaveText("Page 2");
  await card.click();
  await expect(page.getByText("Loading cabinet…")).toHaveCount(0);
  await open.click();
  await expect(
    wardrobe.getByRole("button", {
      name: "Find References link on this shelf",
    }),
  ).toBeVisible();
  expect(reads.filter((url) => url.pathname === detailPath)).toHaveLength(1);
  expect(
    reads.filter((url) => url.pathname === detailPath + "/shelves"),
  ).toHaveLength(1);
  expect(
    reads.filter((url) => url.pathname === detailPath + "/photo"),
  ).toHaveLength(1);
  expect(entryReads()).toHaveLength(1);
  expect(objectReads()).toHaveLength(2);
  expect(
    reads
      .filter((url) => url.pathname === "/api/cabinets")
      .map((url) => url.searchParams.get("offset")),
  ).toEqual(["0", "6", "6"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("keeps shelf tools reachable while browsing a long collection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cabinetFixture(page, {
    seedShelf: ({ id, createdAt, updatedAt }) =>
      Array.from({ length: 9 }, (_, index) => ({
        id: randomUUID(),
        shelfId: id,
        createdAt,
        updatedAt,
        trashedAt: null,
        type: "bookmark",
        title: `Studio reference ${index + 1}`,
        description: "A reference for the next cabinet design.",
        url: `https://example.org/studio/${index + 1}`,
        hostname: "example.org",
      })),
  });
  const portraitUrl = "https://cubby-cabinet-photos.test/studio-avatar.webp";
  await page.route(portraitUrl, async (route) =>
    route.fulfill({
      body: await readFile(fixturePhoto),
      contentType: "image/webp",
    }),
  );
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: { displayName: "Mika", avatarUrl: portraitUrl },
    }),
  );
  await login(page);
  await createShelfForEntry(page, "Design studio", "Reference links");

  const wave = page.getByRole("button", { name: "Wave to Cubby" });
  const profileImage = wave.locator(".profile-avatar img");
  await expect(profileImage).toHaveJSProperty("naturalWidth", 320);
  await wave.press("Enter");
  await expect(page.getByText("Cubby waves back!")).toBeVisible();
  await expect(wave).toBeFocused();
  expect(
    await wave.evaluate(
      (element) => element.getAnimations({ subtree: true }).length,
    ),
  ).toBe(0);
  await expect(
    page.getByRole("button", { name: "Close cabinet" }),
  ).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const animatedStickers = await wave.evaluate((element) => {
    if (!(element instanceof HTMLButtonElement)) return [];
    element.click();
    return [".cabinet-wave-portrait", ":scope > img"].map(
      (selector) => element.querySelector(selector)?.getAnimations().length,
    );
  });
  expect(animatedStickers).toEqual([1, 1]);
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 860 });
    await page.emulateMedia({ colorScheme: width === 320 ? "dark" : "light" });
    const panel = page.getByRole(width === 320 ? "dialog" : "complementary", {
      name: "Reference links",
      exact: true,
    });
    const toolbar = panel.getByText("Add Anything", { exact: true });
    const collection = panel.locator(".entry-shelf-results");
    const savedLinks = panel.getByRole("button", {
      name: "Saved links",
      exact: true,
    });
    const bookmarks = panel.getByRole("list", { name: "Bookmarks" });
    await expect(bookmarks).toBeVisible();
    await expect(savedLinks).toHaveAccessibleDescription("9 entries");
    await savedLinks.press("Enter");
    await expect(savedLinks).toHaveAttribute("aria-expanded", "false");
    await expect(bookmarks).toBeHidden();
    await savedLinks.press("Enter");
    await expect(bookmarks).toBeVisible();
    await expect(panel.getByText("No notes yet")).toBeHidden();
    const toolTop = (await toolbar.boundingBox())?.y;
    expect(toolTop).toBeGreaterThanOrEqual(0);
    await collection.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    expect(
      await collection.evaluate((element) => element.scrollTop),
    ).toBeGreaterThan(0);
    expect((await toolbar.boundingBox())?.y).toBe(toolTop);
    await expect(toolbar).toBeInViewport();
    await pickEntryView(panel, "Notes");
    await expect(panel.getByText("No notes yet")).toBeVisible();
    expect(await collection.evaluate((element) => element.scrollTop)).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});

test("opens a saved wardrobe object at its inventory row and switches shelves inside the panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const previewRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().match(/\/api\/shelves\/[^/]+\/objects$/))
      previewRequests.push(request.url());
  });
  await cabinetFixture(page, {
    seedShelf: ({ id, name, createdAt, updatedAt }) =>
      name === "References"
        ? [
            {
              id: randomUUID(),
              shelfId: id,
              createdAt,
              updatedAt,
              trashedAt: null,
              type: "bookmark",
              title: "Joinery guide",
              description: null,
              url: "https://example.org/joinery",
              hostname: "example.org",
            },
            {
              id: randomUUID(),
              shelfId: id,
              createdAt,
              updatedAt,
              trashedAt: null,
              type: "note",
              title: "Paint colors",
              description: "Warm amber",
            },
          ]
        : [],
  });
  await login(page);
  const { shelfTrigger } = await createShelfForEntry(
    page,
    "Wardrobe",
    "References",
  );
  const panel = page.getByRole("complementary", { name: "References" });
  await panel.getByRole("button", { name: "Close shelf details" }).click();
  const wardrobe = page.locator('.cabinet-scene[data-variant="showcase"]');
  const note = wardrobe.getByRole("button", {
    name: "Find Paint colors on this shelf",
  });
  const widthBeforeOpeningDrawer = (await wardrobe.boundingBox())?.width;
  await expect(
    wardrobe.getByRole("button", { name: "Find Joinery guide on this shelf" }),
  ).toBeVisible();
  expect(previewRequests).toHaveLength(1);
  await note.press("Enter");
  await expect(panel).toHaveCSS("animation-name", "none");
  expect((await wardrobe.boundingBox())?.width).toBe(widthBeforeOpeningDrawer);
  await expect(note).toHaveAttribute("aria-current", "true");
  const row = panel.getByRole("listitem").filter({ hasText: "Paint colors" });
  await expect(row).toBeFocused();
  await expect(panel.getByRole("radio", { name: "Notes" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(note).toBeFocused();
  await expect(note).not.toHaveAttribute("aria-current", "true");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await note.press("Enter");
  await expect(panel).toHaveCSS("animation-name", "shelf-drawer-arrive");
  await expect(row).toBeFocused();
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "reduce" });

  const newShelf = page.getByRole("dialog", { name: "Add shelf" });
  for (const name of ["Supplies", "Plans", "Archive", "Hardware"]) {
    await page.getByRole("button", { name: "Add shelf", exact: true }).click();
    await newShelf.getByRole("textbox", { name: "Shelf name" }).fill(name);
    await newShelf.getByRole("button", { name: "Add shelf" }).click();
    await expect(newShelf).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Next compartments" }).click();
  await expect(
    wardrobe.getByRole("button", { name: "View shelf Archive" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Previous compartments" }).click();
  const index = page.getByRole("region", { name: "Shelf inventory" });
  const search = index.getByRole("searchbox", { name: "Find a shelf" });
  await search.fill("nothing here");
  await expect(index.getByText("No shelves match your search.")).toBeVisible();
  await search.fill("suppl");
  const shelf = index.getByRole("button", { name: "Supplies", exact: true });
  await expect(
    index.getByRole("list", { name: "Browse shelves" }).getByRole("button"),
  ).toHaveCount(1);
  await shelf.click();
  const supplies = page.getByRole("complementary", { name: "Supplies" });
  await expect(supplies).toBeVisible();
  const nextShelf = supplies.getByRole("button", { name: "Next shelf" });
  await nextShelf.press("Enter");
  const plans = page.getByRole("complementary", { name: "Plans" });
  await expect(plans.getByRole("button", { name: "Next shelf" })).toBeFocused();
  await plans.getByRole("button", { name: "Previous shelf" }).click();
  await supplies.getByRole("button", { name: "Close shelf details" }).click();
  await expect(search).toHaveValue("suppl");
  await expect(shelf).toBeFocused();
  await shelf.click();
  await expect(supplies).toBeVisible();
  await page.setViewportSize({ width: 320, height: 860 });
  await page
    .getByRole("dialog", { name: "Supplies" })
    .getByRole("button", { name: "Close dialog" })
    .click();
  await expect(
    page.getByRole("button", { name: "Close cabinet" }),
  ).toBeFocused();
  await page
    .getByRole("combobox", { name: "Show compartment" })
    .selectOption("0");
  await shelfTrigger.click();
  const sheet = page.getByRole("dialog", { name: "References" });
  const switcher = sheet.getByRole("combobox", { name: "Switch shelf" });
  await switcher.selectOption({ label: "Supplies" });
  await expect(page.getByRole("dialog", { name: "Supplies" })).toBeVisible();
  await page.getByRole("button", { name: "Previous shelf" }).click();
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByRole("button", { name: "Previous shelf" }),
  ).toBeDisabled();
  await switcher.selectOption({ label: "Supplies" });
  await expect(
    page.getByText("This shelf is empty", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("shows a saved note before its list refreshes and trashes a linked entry cleanly", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cabinetFixture(page);
  await login(page);
  await createShelfForEntry(page, "Projects", "Ideas");
  const panel = page.getByRole("complementary", { name: "Ideas" });
  await expect(panel.getByText("This shelf is empty")).toBeVisible();
  await addShelfEntry(panel, "Note");
  const editor = page.getByRole("dialog", { name: "Add note" });
  await editor.getByRole("textbox", { name: "Title" }).fill("Birdhouse");
  await editor.getByRole("textbox", { name: "Note body" }).fill("Cedar boards");

  let refresh = () => {};
  const refreshed = new Promise<void>((resolve) => {
    refresh = resolve;
  });
  await page.route(/\/api\/entries\?/, async (route) => {
    await refreshed;
    await route.fallback();
  });
  await editor.getByRole("button", { name: "Save note" }).click();
  await expect(editor).toHaveCount(0);
  const row = panel.getByRole("listitem").filter({ hasText: "Birdhouse" });
  await expect(panel.getByText("Note saved.")).toBeVisible();
  await expect(row).toHaveCount(1);
  const listed = page.waitForResponse(/\/api\/entries\?/);
  refresh();
  await listed;
  await expect(row).toHaveCount(1);

  await panel.getByRole("button", { name: "Close shelf details" }).click();
  await page
    .locator('.cabinet-scene[data-variant="showcase"]')
    .getByRole("button", { name: "Find Birdhouse on this shelf" })
    .click();
  await expect(row).toBeFocused();
  await openEntryActions(page, "Birdhouse");
  await panel.getByRole("button", { name: "Move Birdhouse to Trash" }).click();
  await page
    .getByRole("dialog", { name: "Move Birdhouse to Trash?" })
    .getByRole("button", { name: "Move to Trash" })
    .click();
  await expect(panel.getByText("Birdhouse moved to Trash.")).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

test("starts new screens at the top and restores the Room's position on Back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cabinetFixture(page, {
    seedCabinets: Object.fromEntries(
      Array.from({ length: 6 }, (_, index) => [`Cabinet ${index + 1}`, []]),
    ),
  });
  await login(page);
  const card = page.getByRole("link", { name: "Cabinet 5", exact: true });
  await expect(card).toBeVisible();
  const scrollTop = () => page.evaluate(() => Math.round(window.scrollY));
  await page.evaluate(() => window.scrollTo(0, 340));
  await card.click();
  await expect(page).toHaveTitle("Cabinet 5 · Cubby");
  await expect.poll(scrollTop).toBe(0);
  await page.goBack();
  await expect(card).toBeVisible();
  await expect.poll(scrollTop).toBe(340);
});

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 390, height: 844 },
]) {
  test(`shows the cabinets when the Room opens at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await cabinetFixture(page, {
      seedCabinets: Object.fromEntries(
        Array.from({ length: 7 }, (_, index) => [`Cabinet ${index + 1}`, []]),
      ),
    });
    await login(page);
    const heading = page.getByRole("heading", { name: "Your cabinets" });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const pager = page.getByRole("navigation", { name: "Cabinet pages" });
    await expect(pager).toBeInViewport({ ratio: 1 });
    if (width === 390) {
      const paging = await pager.boundingBox();
      const dock = await page
        .getByRole("navigation", { name: "Main navigation" })
        .boundingBox();
      expect((paging?.y ?? 0) + (paging?.height ?? 0)).toBeLessThan(
        dock?.y ?? 0,
      );
    }
    if (width > 390) {
      for (const name of ["Cabinet 1", "Cabinet 2", "Cabinet 3"])
        await expect(
          page.getByRole("link", { name, exact: true }),
        ).toBeInViewport({ ratio: 1 });
    }

    // The mascot stays on screen, but its label must not cover the controls.
    const launcher = page.getByRole("button", { name: "Open Cubby Bot" });
    const label = launcher.getByText("Cubby Bot", { exact: true });
    await expect(launcher).toBeVisible();
    await expect(label).toBeHidden();
    if (width > 390) {
      await launcher.hover();
      await expect(label).toBeVisible();
      await heading.hover();
      await expect(label).toBeHidden();
      await launcher.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(launcher).toBeFocused();
      await expect(label).toBeVisible();
    }
  });
}

for (const { width, theme } of [
  { width: 1440, theme: "light" },
  { width: 320, theme: "dark" },
] as const) {
  test(`creates, personalizes, reorders, restores, and purges cabinets at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.emulateMedia({
      colorScheme: theme,
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    let shelfReads = 0;
    page.on("request", (request) => {
      if (
        request.method() === "GET" &&
        /\/api\/cabinets\/[^/]+\/shelves$/.test(new URL(request.url()).pathname)
      )
        shelfReads++;
    });
    await cabinetFixture(page, { failRestoreOnce: width === 320 });
    await login(page);
    await expect(page.getByText("No cabinets yet")).toBeVisible();
    const create = page.getByRole("button", {
      name: "Create cabinet",
      exact: true,
    });
    await create.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Create cabinet" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "Enter a cabinet name of 1 to 80 characters.",
    );
    await dialog
      .getByRole("textbox", { name: "Cabinet name" })
      .fill("Reading room");
    for (const label of ["Sage", "Book"]) {
      const radio = dialog.getByRole("radio", { name: label, exact: true });
      await radio.focus();
      await page.keyboard.press("Space");
      await expect(radio).toBeChecked();
    }
    await dialog.getByRole("button", { name: "Create cabinet" }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("link", { name: "Reading room" }).click();
    await expect(
      page.getByRole("heading", { name: "Reading room" }),
    ).toBeVisible();
    const cabinetUrl = page.url();
    await page.getByRole("button", { name: "Customize", exact: true }).click();
    await page.getByRole("button", { name: "Edit cabinet" }).click();
    await expect(dialog.getByRole("radio", { name: "Sage" })).toBeChecked();
    await expect(
      dialog.getByRole("radio", { name: "Book", exact: true }),
    ).toBeChecked();
    await dialog.getByRole("textbox", { name: "Cabinet name" }).fill("Library");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
    const openCabinet = page.getByRole("button", {
      name: "Open cabinet",
      exact: true,
    });
    const closeCabinet = page.getByRole("button", {
      name: "Close cabinet",
      exact: true,
    });
    const stage = page.locator('.cabinet-scene[data-variant="showcase"]');
    await expect(openCabinet).toHaveAttribute("aria-expanded", "false");
    await expect(stage).toHaveAttribute("data-open", "false");
    await expect(
      page.getByRole("heading", { name: "Shelves", exact: true }),
    ).toHaveCount(0);
    expect(shelfReads).toBe(0);
    await openCabinet.focus();
    await page.keyboard.press("Enter");
    await expect(closeCabinet).toBeFocused();
    await expect(closeCabinet).toHaveAttribute("aria-expanded", "true");
    await expect(stage).toHaveAttribute("data-open", "true");
    await expect(page.getByText("No shelves yet")).toBeVisible();
    expect(shelfReads).toBe(1);
    await closeCabinet.click();
    await expect(
      page.getByRole("heading", { name: "Shelves", exact: true }),
    ).toHaveCount(0);
    await openCabinet.click();
    await expect(page.getByText("No shelves yet")).toBeVisible();
    expect(shelfReads).toBe(1);

    for (const name of ["Favorites", "To read", "Temporary"]) {
      await page
        .getByRole("button", { name: "Add shelf", exact: true })
        .click();
      await dialog.getByRole("textbox", { name: "Shelf name" }).fill(name);
      await dialog
        .getByRole("button", { name: "Add shelf", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
    }
    await openShelfOptions(page, "To read");
    await page.getByRole("button", { name: "Rename To read" }).click();
    await dialog.getByRole("textbox", { name: "Shelf name" }).fill("Read next");
    await dialog.getByRole("button", { name: "Save name" }).click();
    const move = page.getByRole("button", { name: "Move Read next up" });
    await move.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Shelf order saved.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Move Read next down" }),
    ).toBeVisible();
    await openShelfOptions(page, "Temporary");
    await page.getByRole("button", { name: "Delete Temporary" }).click();
    await dialog.getByRole("button", { name: "Delete shelf" }).click();
    await expect(dialog).toHaveCount(0);
    const shelfNames = page
      .getByRole("list", { name: "Shelves in order" })
      .getByRole("listitem");
    await page.reload();
    await openCabinet.click();
    await expect(shelfNames).toHaveText(["Read next", "Favorites"]);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);

    await page.getByRole("button", { name: "Move to Trash" }).click();
    await dialog.getByRole("button", { name: "Move to Trash" }).click();
    await expect(page.getByText("Library moved to Trash.")).toBeVisible();
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await undo.click();
    if (width === 320) {
      await expect(page.getByRole("alert")).toHaveText(
        "Could not complete that change. Try again.",
      );
      await undo.click();
    }
    await expect(
      page.getByText("Library was restored to Dashboard."),
    ).toBeVisible();
    await expect(undo).toHaveCount(0);
    await page.getByRole("link", { name: "Your cabinets" }).click();
    await page.getByRole("link", { name: "Library" }).click();
    await openCabinet.click();
    await expect(shelfNames).toHaveText(["Read next", "Favorites"]);

    await page.getByRole("button", { name: "Move to Trash" }).click();
    await dialog.getByRole("button", { name: "Move to Trash" }).click();
    await expect(page).toHaveURL(/\/trash$/);
    await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
    const filters = page.getByRole("group", { name: "Filter by type" });
    const all = filters.getByRole("radio", { name: "All", exact: true });
    const typePicker = filters.getByRole("combobox", {
      name: "Filter by type",
    });
    if (width === 320) await expect(typePicker).toHaveValue("all");
    else await expect(all).toBeChecked();
    await expect(page.getByText("No trashed bookmarks")).toHaveCount(0);
    await expect(page.getByText("Trash is empty")).toHaveCount(0);
    if (width === 320) await typePicker.selectOption("cabinet");
    else {
      await all.press("ArrowRight");
      await expect(
        filters.getByRole("radio", { name: "Cabinets" }),
      ).toBeChecked();
    }
    await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
    if (width === 320) await typePicker.selectOption("bookmark");
    else await filters.getByText("Links", { exact: true }).click();
    await expect(page.getByText("No trashed bookmarks")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Library" })).toHaveCount(0);
    if (width === 320) await typePicker.selectOption("all");
    else await filters.getByText("All", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.goto(cabinetUrl);
    await expect(
      page.getByRole("heading", { name: "Cabinet unavailable" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Open Trash" }).click();
    await page.getByRole("button", { name: "Restore Library" }).click();
    await expect(
      page.getByText("Library was restored to Dashboard."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Your cabinets" }).click();
    await page.getByRole("link", { name: "Library" }).click();
    await openCabinet.click();
    await expect(shelfNames).toHaveText(["Read next", "Favorites"]);

    await page.getByRole("button", { name: "Move to Trash" }).click();
    await dialog.getByRole("button", { name: "Move to Trash" }).click();
    await page
      .getByRole("button", { name: "Delete Library permanently" })
      .click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
    await page
      .getByRole("button", { name: "Delete Library permanently" })
      .click();
    await dialog
      .getByRole("button", { name: "Delete permanently", exact: true })
      .click();
    await expect(page.getByText("Trash is empty")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Trash is empty")).toBeVisible();
  });
}

test("retries a failed cabinet list and preserves input when saving fails", async ({
  page,
}) => {
  await cabinetFixture(page, { failCreateOnce: true });
  let listUnavailable = true;
  await page.route(/\/api\/cabinets\?/, (route) =>
    listUnavailable ? route.fulfill({ status: 503 }) : route.fallback(),
  );
  await login(page);
  await expect(page.getByRole("alert")).toHaveText(
    "Could not load your cabinets.",
  );
  listUnavailable = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No cabinets yet")).toBeVisible();
  const create = page.getByRole("button", {
    name: "Create cabinet",
    exact: true,
  });
  await create.click();
  const dialog = page.getByRole("dialog");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();
  await create.click();
  const name = dialog.getByRole("textbox", { name: "Cabinet name" });
  await name.fill("Recipes");
  await dialog.getByRole("button", { name: "Create cabinet" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Could not create this cabinet. Try again.",
  );
  await expect(name).toHaveValue("Recipes");
  await dialog.getByRole("button", { name: "Create cabinet" }).click();
  await expect(page.getByRole("link", { name: "Recipes" })).toBeVisible();
});

test("requires sign-in for a direct Trash link and returns there after verification", async ({
  page,
}) => {
  await cabinetFixture(page);
  await page.goto("/trash");
  await expect(page).toHaveURL(/\/login$/);
  await submitLogin(page);
  await expect(page).toHaveURL(/\/trash$/);
  await expect(page.getByText("Trash is empty")).toBeVisible();
});

test("keeps the cabinet finish, stickers, and framed photo after reload and restore", async ({
  page,
}) => {
  const width = 320;
  await page.setViewportSize({ width, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await cabinetFixture(page);
  await login(page);
  await page
    .getByRole("button", { name: "Create cabinet", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Cabinet name" }).fill("Keepsakes");
  await dialog.getByRole("button", { name: "Create cabinet" }).click();
  await page.getByRole("link", { name: "Keepsakes" }).click();

  const customize = page.getByRole("button", {
    name: "Customize",
    exact: true,
  });
  const edit = page.getByRole("button", { name: "Edit cabinet", exact: true });
  await expect(customize).toHaveAttribute("aria-expanded", "false");
  await customize.press("Enter");
  await expect(customize).toHaveAttribute("aria-expanded", "true");
  await expect(edit).toHaveAccessibleDescription("Color, finish, and stickers");
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(edit).toHaveCount(0);
  await expect(customize).toBeFocused();
  await customize.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const finish = dialog.getByRole("radio", { name: "Woodgrain" });
  const sticker = dialog.getByRole("combobox", {
    name: "Upper left",
    exact: true,
  });
  await finish.focus();
  await page.keyboard.press("Space");
  await sticker.selectOption({ label: "Star" });
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(customize).toBeFocused();
  const showcase = page.locator('.cabinet-scene[data-variant="showcase"]');
  await expect(showcase).toHaveAttribute("data-finish", "woodgrain");
  await expect(
    showcase.locator('[data-slot="top-left"][data-sticker="star"]'),
  ).toBeVisible();

  await customize.click();
  await page.getByRole("button", { name: "Frame photo" }).click();
  await expect(dialog).toHaveAccessibleName("Cabinet photo");
  await dialog.getByLabel("Photo", { exact: true }).setInputFiles({
    name: "keepsake.webp",
    mimeType: "image/webp",
    buffer: await readFile(fixturePhoto),
  });
  await dialog.getByRole("button", { name: "Save photo" }).click();
  await expect(dialog).toHaveCount(0);
  const framedPhoto = showcase.locator(`img[src^="${fixturePhotoOrigin}/"]`);
  await expect(framedPhoto).toBeVisible();
  await expect
    .poll(() =>
      framedPhoto.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);

  await page.reload();
  await expect(framedPhoto).toBeVisible();
  await customize.click();
  await edit.click();
  await expect(finish).toBeChecked();
  await expect(sticker).toHaveValue("star");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Move to Trash" }).click();
  await dialog.getByRole("button", { name: "Move to Trash" }).click();
  await page.getByRole("button", { name: "Restore Keepsakes" }).click();
  await page.getByRole("link", { name: "Your cabinets" }).click();
  await page.getByRole("link", { name: "Keepsakes" }).click();
  await expect(framedPhoto).toBeVisible();

  await customize.click();
  await page.getByRole("button", { name: "Change photo" }).click();
  await dialog.getByRole("button", { name: "Remove photo" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(framedPhoto).toHaveCount(0);
  await page.reload();
  await customize.click();
  await expect(page.getByRole("button", { name: "Frame photo" })).toBeVisible();
});

test("recognizes complete web addresses and falls back when a path cannot be read", () => {
  expect(
    readShelfLink("https://example.com/notes/cabinet-ideas?view=full#tips"),
  ).toEqual({
    href: "https://example.com/notes/cabinet-ideas?view=full#tips",
    hostname: "example.com",
    title: "Cabinet ideas",
  });
  expect(readShelfLink("HTTP://example.com/")?.href).toBe(
    "http://example.com/",
  );
  expect(readShelfLink("https://example.com/123")?.title).toBe("example.com");
  expect(readShelfLink("https://example.com/%E0%A4%A")?.title).toBe(
    "example.com",
  );

  for (const name of [
    "Reading notes",
    "javascript:alert(1)",
    "data:text/plain,note",
    "//example.com/notes",
    "https:///example.com/notes",
    "https://example.com/note with space",
    "https://example.com/\nnotes",
    "https://example.com/\u0000notes",
    "https://example.com/\\notes",
    "https://reader@example.com/notes",
    "https://reader:pass@example.com/notes",
    "https://@example.com/notes",
  ]) {
    expect(readShelfLink(name), JSON.stringify(name)).toBeNull();
  }
});

test("opens a saved shelf link in an adjacent desktop panel and a mobile bottom sheet", async ({
  page,
}) => {
  const href = "https://example.com/notes/cabinet-ideas?view=full#tips";
  const unsafeName = "javascript:alert(1)";
  const dialog = page.getByRole("dialog");
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cabinetFixture(page);
  await login(page);

  await page
    .getByRole("button", { name: "Create cabinet", exact: true })
    .click();
  await dialog.getByRole("textbox", { name: "Cabinet name" }).fill("Research");
  await dialog.getByRole("button", { name: "Create cabinet" }).click();
  await page.getByRole("link", { name: "Research" }).click();

  const openCabinet = page.getByRole("button", {
    name: "Open cabinet",
    exact: true,
  });
  await openCabinet.click();
  for (const name of [href, "Reading notes", unsafeName]) {
    await page.getByRole("button", { name: "Add shelf", exact: true }).click();
    await dialog.getByRole("textbox", { name: "Shelf name" }).fill(name);
    await dialog
      .getByRole("button", { name: "Add shelf", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
  }

  await page.reload();
  await openCabinet.click();

  const shelfList = page.getByRole("list", { name: "Shelves in order" });
  const shelfLink = shelfList.getByRole("link", {
    name: "Cabinet ideas",
    exact: true,
  });
  await expect(shelfLink).toHaveAttribute("href", href);
  await expect(shelfList.getByRole("link")).toHaveCount(1);
  await expect(
    shelfList.getByText("Reading notes", { exact: true }),
  ).toBeVisible();
  await expect(shelfList.getByText(unsafeName, { exact: true })).toBeVisible();

  const artwork = page.locator('.cabinet-scene[data-variant="showcase"]');
  const artLabel = artwork.getByRole("button", {
    name: "View shelf Cabinet ideas",
    exact: true,
  });
  const panel = page.getByRole("complementary", { name: "Cabinet ideas" });
  await artLabel.press("Enter");
  await expect(artLabel).toHaveAttribute("aria-pressed", "true");
  await expect(
    panel.getByRole("heading", { name: "Cabinet ideas" }),
  ).toBeFocused();
  await expect(panel.getByText("example.com", { exact: true })).toBeVisible();
  await expect(panel.getByText(href, { exact: true })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  const artworkBox = await artwork.boundingBox();
  const panelBox = await panel.boundingBox();
  expect(panelBox?.x).toBeGreaterThan(
    (artworkBox?.x ?? 0) + (artworkBox?.width ?? 0),
  );

  const openLink = panel.getByRole("link", { name: "Open link" });
  await expect(openLink).toHaveAttribute("href", href);
  await expect(openLink).toHaveAttribute("target", "_blank");
  await expect(openLink).toHaveAttribute("rel", /\bnoopener\b/);
  await expect(openLink).toHaveAttribute("rel", /\bnoreferrer\b/);
  await page
    .context()
    .route(
      /^https:\/\/example\.com\/notes\/cabinet-ideas\?view=full(?:#tips)?$/,
      (route) =>
        route.fulfill({
          body: "Cabinet ideas fixture",
          contentType: "text/plain",
        }),
    );
  const [newTab] = await Promise.all([
    page.context().waitForEvent("page"),
    openLink.click(),
  ]);
  await expect(newTab).toHaveURL(href);
  await newTab.close();
  await expect(panel).toBeVisible();
  await panel
    .getByRole("button", { name: "Close shelf details" })
    .press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(artLabel).toHaveAttribute("aria-pressed", "false");
  await expect(artLabel).toBeFocused();

  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const listDetails = shelfList.getByRole("button", {
    name: "Link details for Cabinet ideas",
  });
  await listDetails.click();
  await expect(dialog).toHaveAccessibleName("Cabinet ideas");
  await expect(dialog.getByRole("link", { name: "Open link" })).toHaveAttribute(
    "href",
    href,
  );
  await expect(panel).toHaveCount(0);
  await expect
    .poll(() =>
      dialog.evaluate((element) =>
        Math.round(element.getBoundingClientRect().bottom),
      ),
    )
    .toBe(860);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(listDetails).toBeFocused();
  await expect(listDetails).toHaveAttribute("aria-pressed", "false");
});

for (const { width, theme } of [
  { width: 1440, theme: "light" },
  { width: 320, theme: "dark" },
] as const) {
  test(`saves, edits, and reopens shelf bookmarks at ${width}px`, async ({
    page,
  }) => {
    const isMobile = width === 320;
    const cabinetName = "Projects";
    const shelfName = "References";
    const title = "Design reading";
    const editedTitle = "Design reading list";
    const firstUrl = "https://example.com/reading";
    const savedUrl = "https://example.org/design?topic=layout#notes";
    const description = "Useful references for our next design review.";

    await page.setViewportSize({ width, height: 860 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await cabinetFixture(page, { failBookmarkSaveOnce: isMobile });
    await login(page);
    const { cabinetLink, openCabinet, shelfTrigger } =
      await createShelfForEntry(page, cabinetName, shelfName);
    const panel = page.getByRole(isMobile ? "dialog" : "complementary", {
      name: shelfName,
      exact: true,
    });
    await expect(panel.getByText("This shelf is empty")).toBeVisible();
    await pickEntryView(panel, "Links");
    await expect(
      panel.getByText("No links yet", { exact: true }),
    ).toBeVisible();

    await addShelfEntry(panel, "Link");
    const addLink = page.getByRole("dialog", { name: "Add link", exact: true });
    const addUrl = addLink.getByRole("textbox", { name: "URL", exact: true });
    const addTitle = addLink.getByRole("textbox", {
      name: "Title",
      exact: true,
    });
    const addDescription = addLink.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    const saveNewLink = addLink.getByRole("button", {
      name: "Save link",
      exact: true,
    });
    await addTitle.fill(title);
    await addDescription.fill(description);
    if (isMobile) {
      await addUrl.fill("example.com/reading");
      await saveNewLink.click();
      await expect(addUrl).toHaveAttribute("aria-invalid", "true");
      await expect(addUrl).toHaveValue("example.com/reading");
    }
    await addUrl.fill(firstUrl);
    await saveNewLink.click();
    if (isMobile) {
      await expect(
        addLink.getByText("Choose another URL.", { exact: true }),
      ).toBeVisible();
      await expect(addTitle).toHaveValue(title);
      await expect(addDescription).toHaveValue(description);
      await expect(addUrl).toHaveValue(firstUrl);
      await saveNewLink.click();
    }
    await expect(addLink).toHaveCount(0);
    await expect(panel.getByText(title, { exact: true })).toBeVisible();
    await expect(panel.getByText(description, { exact: true })).toBeVisible();

    const editButton = panel.getByRole("button", {
      name: `Edit ${title}`,
      exact: true,
    });
    const actions = panel.getByLabel(`Actions for ${title}`, { exact: true });
    await expect(editButton).toBeHidden();
    await actions.click();
    await editButton.click();
    const editLink = page.getByRole("dialog", {
      name: "Edit link",
      exact: true,
    });
    const editTitle = editLink.getByRole("textbox", {
      name: "Title",
      exact: true,
    });
    await editTitle.press("Escape");
    await expect(editLink).toHaveCount(0);
    await expect(actions).toBeFocused();
    await actions.click();
    await editButton.click();
    await expect(
      editLink.getByRole("textbox", { name: "Description", exact: true }),
    ).toHaveValue(description);
    await editTitle.fill(editedTitle);
    await editLink
      .getByRole("textbox", { name: "URL", exact: true })
      .fill(savedUrl);
    await editLink
      .getByRole("button", { name: "Save link", exact: true })
      .click();
    await expect(editLink).toHaveCount(0);
    await expect(panel.getByText(editedTitle, { exact: true })).toBeVisible();

    await page.reload();
    await openCabinet.click();
    await shelfTrigger.click();
    await expect(panel.getByText(editedTitle, { exact: true })).toBeVisible();
    await expect(panel.getByText(description, { exact: true })).toBeVisible();
    await expect(panel.getByText("example.org", { exact: true })).toBeVisible();
    const openLink = panel.getByRole("link", {
      name: "Open link",
      exact: true,
    });
    await expect(openLink).toHaveAttribute("href", savedUrl);
    await expect(openLink).toHaveAttribute("rel", /\bnoopener\b/);
    await page
      .context()
      .route(
        /^https:\/\/example\.org\/design\?topic=layout(?:#notes)?$/,
        (route) =>
          route.fulfill({
            body: "Design reading fixture",
            contentType: "text/plain",
          }),
      );
    const [newTab] = await Promise.all([
      page.context().waitForEvent("page"),
      openLink.click(),
    ]);
    await expect(newTab).toHaveURL(savedUrl);
    await newTab.close();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);

    if (isMobile) {
      const moveToTrash = async () => {
        await openEntryActions(page, editedTitle);
        await panel
          .getByRole("button", {
            name: `Move ${editedTitle} to Trash`,
            exact: true,
          })
          .click();
        await page
          .getByRole("dialog", {
            name: `Move ${editedTitle} to Trash?`,
            exact: true,
          })
          .getByRole("button", { name: "Move to Trash", exact: true })
          .click();
        await expect(
          panel.getByText("No links yet", { exact: true }),
        ).toBeVisible();
        await panel
          .getByRole("link", { name: "Open Trash", exact: true })
          .click();
        await expect(page).toHaveURL(/\/trash$/);
        await expect(
          page.getByRole("heading", { name: "Trashed bookmarks", exact: true }),
        ).toBeVisible();
      };

      await moveToTrash();
      const restore = page.getByRole("button", {
        name: `Restore ${editedTitle}`,
        exact: true,
      });
      await restore.click();
      await expect(restore).toHaveCount(0);
      await page
        .getByRole("link", { name: "Your cabinets", exact: true })
        .click();
      await cabinetLink.click();
      await openCabinet.click();
      await shelfTrigger.click();
      await expect(panel.getByText(editedTitle, { exact: true })).toBeVisible();

      await moveToTrash();
      const purge = page.getByRole("button", {
        name: `Delete ${editedTitle} permanently`,
        exact: true,
      });
      await purge.click();
      const confirmation = page.getByRole("dialog", {
        name: `Delete ${editedTitle} permanently?`,
        exact: true,
      });
      await confirmation
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await expect(purge).toBeVisible();
      await purge.click();
      await confirmation
        .getByRole("button", { name: "Delete permanently", exact: true })
        .click();
      await expect(purge).toHaveCount(0);
    }
  });
}

for (const { width, theme } of [
  { width: 1440, theme: "light" },
  { width: 320, theme: "dark" },
] as const) {
  test(`saves, reads, and edits shelf notes at ${width}px`, async ({
    page,
  }) => {
    const mobile = width === 320;
    const title = "Packing checklist";
    const editedTitle = "Weekend packing checklist";
    const body = "  Bring a jacket\n\nPack a notebook.";
    const editedBody = "  Bring a rain jacket\n\nPack two notebooks.  ";
    await page.setViewportSize({ width, height: 860 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await cabinetFixture(page, { failNoteSaveOnce: mobile });
    await login(page);

    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const cabinet = page.getByRole("link", { name: "Travel", exact: true });
    const dialog = (name: string) =>
      page.getByRole("dialog", { name, exact: true });
    const shelf = page.getByRole(mobile ? "dialog" : "complementary", {
      name: "Weekend",
      exact: true,
    });
    const shelfTrigger = page
      .locator('.cabinet-scene[data-variant="showcase"]')
      .getByRole("button", { name: "View shelf Weekend", exact: true });
    const noteSection = shelf.getByRole("region", {
      name: "Notes",
      exact: true,
    });

    await button("Create cabinet").click();
    await dialog("Create cabinet")
      .getByRole("textbox", { name: "Cabinet name" })
      .fill("Travel");
    await dialog("Create cabinet")
      .getByRole("button", { name: "Create cabinet", exact: true })
      .click();
    await cabinet.click();
    await button("Open cabinet").click();
    await button("Add shelf").click();
    await dialog("Add shelf")
      .getByRole("textbox", { name: "Shelf name" })
      .fill("Weekend");
    await dialog("Add shelf")
      .getByRole("button", { name: "Add shelf", exact: true })
      .click();
    await shelfTrigger.click();
    await pickEntryView(shelf, "Notes");
    await expect(noteSection.getByText("No notes yet")).toBeVisible();

    await addShelfEntry(shelf, "Note");
    const add = dialog("Add note");
    const bodyField = (name: string) =>
      dialog(name).getByRole("textbox", { name: "Note body" });
    const submit = (name: string) =>
      dialog(name).getByRole("button", { name: "Save note", exact: true });
    await add.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    if (mobile) {
      await submit("Add note").click();
      await expect(bodyField("Add note")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
    }
    await bodyField("Add note").fill(body);
    await submit("Add note").click();
    if (mobile) {
      await expect(add.getByRole("alert")).toHaveText(
        "Review the note body and try again.",
      );
      await expect(bodyField("Add note")).toHaveValue(body);
      await expect(
        add.getByRole("textbox", { name: "Title", exact: true }),
      ).toHaveValue(title);
      await submit("Add note").click();
    }
    await expect(
      noteSection.getByRole("heading", { name: title }),
    ).toBeVisible();

    await button(`Read ${title}`).click();
    expect(await dialog(title).locator(".note-body").textContent()).toBe(body);
    await page.keyboard.press("Escape");
    await expect(button(`Read ${title}`)).toBeFocused();
    await openEntryActions(page, title);
    await button(`Edit ${title}`).click();
    await expect(bodyField("Edit note")).toHaveValue(body);
    await dialog("Edit note")
      .getByRole("textbox", { name: "Title", exact: true })
      .fill(editedTitle);
    await bodyField("Edit note").fill(editedBody);
    await submit("Edit note").click();
    await expect(
      noteSection.getByRole("heading", { name: editedTitle }),
    ).toBeVisible();

    await page.reload();
    await button("Open cabinet").click();
    await shelfTrigger.click();
    await button(`Read ${editedTitle}`).click();
    expect(await dialog(editedTitle).locator(".note-body").textContent()).toBe(
      editedBody,
    );
    await dialog(editedTitle).getByRole("button", { name: "Done" }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);

    if (mobile) {
      const moveToTrash = async () => {
        await openEntryActions(page, editedTitle);
        await button(`Move ${editedTitle} to Trash`).click();
        await dialog(`Move ${editedTitle} to Trash?`)
          .getByRole("button", { name: "Move to Trash", exact: true })
          .click();
        await expect(noteSection.getByText("No notes yet")).toBeVisible();
        await noteSection.getByRole("link", { name: "Open Trash" }).click();
        await expect(
          page.getByRole("heading", { name: "Trashed notes" }),
        ).toBeVisible();
      };
      await moveToTrash();
      await button(`Restore ${editedTitle}`).click();
      await expect(
        page.getByText(`${editedTitle} was restored to its shelf.`),
      ).toBeVisible();
      await page
        .getByRole("link", { name: "Your cabinets", exact: true })
        .click();
      await cabinet.click();
      await button("Open cabinet").click();
      await shelfTrigger.click();
      await button(`Read ${editedTitle}`).click();
      expect(
        await dialog(editedTitle).locator(".note-body").textContent(),
      ).toBe(editedBody);
      await dialog(editedTitle).getByRole("button", { name: "Done" }).click();

      await moveToTrash();
      const purge = button(`Delete ${editedTitle} permanently`);
      await purge.click();
      await dialog(`Delete ${editedTitle} permanently?`)
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await expect(purge).toBeVisible();
      await purge.click();
      await dialog(`Delete ${editedTitle} permanently?`)
        .getByRole("button", { name: "Delete permanently", exact: true })
        .click();
      await expect(
        page.getByText(`${editedTitle} was permanently deleted.`),
      ).toBeVisible();
      await expect(purge).toHaveCount(0);
    }
  });
}

test("finds a movie-page poster and supports a manual poster on a narrow shelf", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await cabinetFixture(page);
  await login(page);

  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = (name: string) =>
    page.getByRole("dialog", { name, exact: true });
  await button("Create cabinet").click();
  const create = dialog("Create cabinet");
  await create
    .getByRole("textbox", { name: "Cabinet name" })
    .fill("Entertainment");
  await create.getByRole("button", { name: "Create cabinet" }).click();
  await page.getByRole("link", { name: "Entertainment", exact: true }).click();
  await button("Open cabinet").click();
  await button("Add shelf").click();
  const addShelf = dialog("Add shelf");
  await addShelf
    .getByRole("textbox", { name: "Shelf name" })
    .fill("Weekend Watchlist");
  await addShelf.getByRole("button", { name: "Add shelf" }).click();
  const shelf = page
    .locator('.cabinet-scene[data-variant="showcase"]')
    .getByRole("button", { name: "View shelf Weekend Watchlist" });
  await shelf.click();
  const shelfPanel = dialog("Weekend Watchlist");
  await pickEntryView(shelfPanel, "Watchlist");
  const group = page.getByRole("region", { name: "Movies & Series" });
  await expect(group.getByText("No movies or series yet")).toBeVisible();

  await addShelfEntry(shelfPanel, "Movie or series");
  const add = dialog("Add movie or series");
  await add.getByRole("textbox", { name: "Title" }).fill("Weekend Show");
  await add
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption("series");
  const source = add.getByRole("textbox", { name: "Movie-page URL" });
  await source.fill("https://movies.example.com/without-preview");
  await add.getByRole("button", { name: "Find poster" }).click();
  await expect(add.getByRole("status")).toHaveText(
    "No preview found. You can paste a poster URL.",
  );
  await expect(add.getByRole("textbox", { name: "Title" })).toHaveValue(
    "Weekend Show",
  );
  await source.fill("https://movies.example.com/with-poster");
  await add.getByRole("button", { name: "Find poster" }).click();
  await expect(add.getByRole("textbox", { name: "Poster URL" })).toHaveValue(
    automaticPoster,
  );
  await add.getByRole("button", { name: "Save entry" }).click();
  const card = group.getByRole("listitem");
  await expect(card.locator("img")).toHaveAttribute("src", automaticPoster);

  await openEntryActions(page, "Weekend Show");
  await button("Edit Weekend Show").click();
  const edit = dialog("Edit movie or series");
  await edit.getByRole("textbox", { name: "Poster URL" }).fill(manualPoster);
  await edit
    .getByRole("combobox", { name: "Watch status" })
    .selectOption("finished");
  await edit.getByRole("button", { name: "Save entry" }).click();
  await expect(card.locator("img")).toHaveAttribute("src", manualPoster);
  await page.reload();
  await button("Open cabinet").click();
  await shelf.click();
  await expect(card.getByText("Series \u00b7 Finished")).toBeVisible();
  await expect(card.locator("img")).toHaveAttribute("src", manualPoster);
  await expect
    .poll(() =>
      card
        .locator("img")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );

  await openEntryActions(page, "Weekend Show");
  await button("Move Weekend Show to Trash").click();
  await dialog("Move Weekend Show to Trash?")
    .getByRole("button", { name: "Move to Trash" })
    .click();
  await group.getByRole("link", { name: "Open Trash" }).click();
  const trash = page.getByRole("region", { name: "Trashed movies and series" });
  await trash.getByRole("button", { name: "Restore Weekend Show" }).click();
  await expect(
    trash.getByText("Weekend Show was restored to its shelf."),
  ).toBeVisible();
});

test("keeps physical item quantity, condition and Trash state on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await cabinetFixture(page, { failPhysicalItemSaveOnce: true });
  await login(page);

  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = (name: string) =>
    page.getByRole("dialog", { name, exact: true });
  const cabinet = page.getByRole("link", { name: "Supplies", exact: true });
  await button("Create cabinet").click();
  await dialog("Create cabinet")
    .getByRole("textbox", { name: "Cabinet name" })
    .fill("Supplies");
  await dialog("Create cabinet")
    .getByRole("button", { name: "Create cabinet" })
    .click();
  await cabinet.click();
  await button("Open cabinet").click();
  await button("Add shelf").click();
  await dialog("Add shelf")
    .getByRole("textbox", { name: "Shelf name" })
    .fill("Adapters");
  await dialog("Add shelf").getByRole("button", { name: "Add shelf" }).click();

  const shelf = page
    .locator('.cabinet-scene[data-variant="showcase"]')
    .getByRole("button", { name: "View shelf Adapters" });
  await shelf.click();
  const shelfPanel = dialog("Adapters");
  await pickEntryView(shelfPanel, "Items");
  const group = page.getByRole("region", {
    name: "Physical items",
    exact: true,
  });
  await expect(group.getByText("No physical items yet")).toBeVisible();
  await addShelfEntry(shelfPanel, "Physical item");
  const add = dialog("Add item");
  const title = add.getByRole("textbox", { name: "Title" });
  const quantity = add.getByRole("textbox", { name: "Quantity" });
  const condition = add.getByRole("textbox", { name: "Condition" });
  const save = add.getByRole("button", { name: "Save item" });
  await title.fill("USB adapters");
  await condition.fill("Good");
  await quantity.fill("0");
  await save.click();
  await expect(quantity).toHaveAttribute("aria-invalid", "true");
  await expect(title).toHaveValue("USB adapters");
  await quantity.fill("3");
  await save.click();
  await expect(add.getByRole("alert")).toHaveText(
    "Review the condition and retry.",
  );
  await expect(quantity).toHaveValue("3");
  await expect(condition).toHaveValue("Good");
  await save.click();

  const card = group.getByRole("listitem");
  await expect(card.getByText("Quantity 3 \u00b7 Good")).toBeVisible();
  await openEntryActions(page, "USB adapters");
  await button("Edit USB adapters").click();
  const edit = dialog("Edit item");
  await edit.getByRole("textbox", { name: "Quantity" }).fill("2");
  await edit
    .getByRole("textbox", { name: "Condition" })
    .fill("Minor scratches");
  await edit.getByRole("button", { name: "Save item" }).click();
  await expect(
    card.getByText("Quantity 2 \u00b7 Minor scratches"),
  ).toBeVisible();
  await page.reload();
  await button("Open cabinet").click();
  await shelf.click();
  await expect(
    card.getByText("Quantity 2 \u00b7 Minor scratches"),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );

  async function moveToTrash() {
    await openEntryActions(page, "USB adapters");
    await button("Move USB adapters to Trash").click();
    await dialog("Move USB adapters to Trash?")
      .getByRole("button", { name: "Move to Trash" })
      .click();
    await group.getByRole("link", { name: "Open Trash" }).click();
  }

  await moveToTrash();
  const trash = page.getByRole("region", { name: "Trashed physical items" });
  await expect(
    trash.getByText("Quantity 2 \u00b7 Minor scratches"),
  ).toBeVisible();
  await trash.getByRole("button", { name: "Restore USB adapters" }).click();
  await expect(
    trash.getByText("USB adapters was restored to its shelf."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Your cabinets", exact: true }).click();
  await cabinet.click();
  await button("Open cabinet").click();
  await shelf.click();
  await expect(
    card.getByText("Quantity 2 \u00b7 Minor scratches"),
  ).toBeVisible();

  await moveToTrash();
  await trash
    .getByRole("button", { name: "Delete USB adapters permanently" })
    .click();
  await dialog("Delete USB adapters permanently?")
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  await expect(
    trash.getByText("USB adapters was permanently deleted."),
  ).toBeVisible();
});

test("previews, saves, reopens, and restores an image on a narrow shelf", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await cabinetFixture(page, { failImageSaveOnce: true });
  await page.route(`${fixturePhotoOrigin}/**`, async (route) =>
    route.fulfill({
      contentType: "image/webp",
      body: await readFile(fixturePhoto),
    }),
  );
  await login(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = (name: string) =>
    page.getByRole("dialog", { name, exact: true });
  await button("Create cabinet").click();
  await dialog("Create cabinet")
    .getByRole("textbox", { name: "Cabinet name" })
    .fill("Programming");
  await dialog("Create cabinet")
    .getByRole("button", { name: "Create cabinet" })
    .click();
  await page.getByRole("link", { name: "Programming", exact: true }).click();
  await button("Open cabinet").click();
  await button("Add shelf").click();
  await dialog("Add shelf")
    .getByRole("textbox", { name: "Shelf name" })
    .fill("References");
  await dialog("Add shelf").getByRole("button", { name: "Add shelf" }).click();
  const shelf = page
    .locator('.cabinet-scene[data-variant="showcase"]')
    .getByRole("button", { name: "View shelf References" });
  await shelf.click();
  const panel = dialog("References");
  await addShelfEntry(panel, "Image");
  const editor = dialog("Add an image");
  const input = editor.locator('input[aria-label="Image file"]');
  const title = editor.getByRole("textbox", { name: "Title" });
  await title.fill("SQL cheat sheet");
  await input.setInputFiles({
    name: "reference.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("unsupported"),
  });
  await expect(editor.getByRole("alert")).toContainText(
    "Choose a JPEG, PNG, or WebP",
  );
  await expect(title).toHaveValue("SQL cheat sheet");
  await input.setInputFiles({
    name: "reference.webp",
    mimeType: "image/webp",
    buffer: await readFile(fixturePhoto),
  });
  await expect(
    editor.getByRole("img", { name: "Selected image preview" }),
  ).toBeVisible();
  await editor.getByText("Category and tags", { exact: true }).click();
  await editor.getByRole("textbox", { name: "Category" }).fill("References");
  await editor.getByRole("textbox", { name: "Tags" }).fill("SQL, Learning");
  const save = editor.getByRole("button", { name: "Save image" });
  await save.click();
  await expect(editor.getByRole("alert")).toHaveText(
    "Image storage is unavailable. Try again.",
  );
  await expect(title).toHaveValue("SQL cheat sheet");
  await save.click();
  const group = page.getByRole("region", { name: "Images", exact: true });
  await expect(group.getByText("Image saved.")).toBeVisible();
  await expect(group.getByText("Learning")).toBeVisible();
  await page.reload();
  await button("Open cabinet").click();
  await shelf.click();
  await pickEntryView(panel, "Images");
  await button("View image SQL cheat sheet").click();
  const viewer = dialog("SQL cheat sheet");
  await expect(
    viewer.getByRole("img", { name: "SQL cheat sheet" }),
  ).toHaveAttribute("src", manualPoster);
  await expect
    .poll(() =>
      viewer
        .locator("img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.keyboard.press("Escape");
  await openEntryActions(page, "SQL cheat sheet");
  await button("Move SQL cheat sheet to Trash").click();
  await dialog("Move SQL cheat sheet to Trash?")
    .getByRole("button", { name: "Move to Trash" })
    .click();
  await group.getByRole("link", { name: "Open Trash" }).click();
  const trash = page.getByRole("region", { name: "Trashed images" });
  await trash.getByRole("button", { name: "Restore SQL cheat sheet" }).click();
  await expect(
    trash.getByText("SQL cheat sheet was restored to its shelf."),
  ).toBeVisible();
});

async function openSmartAddEditor(page: Page, mobile: boolean) {
  await login(page);
  await page.getByRole("link", { name: "Workshop", exact: true }).click();
  await page.getByRole("button", { name: "Open cabinet", exact: true }).click();
  await page
    .locator('.cabinet-scene[data-variant="showcase"]')
    .getByRole("button", { name: "View shelf References" })
    .click();
  const shelf = page.getByRole(mobile ? "dialog" : "complementary", {
    name: "References",
    exact: true,
  });
  await addShelfEntry(shelf, "Image");
  return page.getByRole("dialog", { name: "Add an image", exact: true });
}

async function selectAnalysisImage(editor: Locator, name: string) {
  await editor.locator('input[aria-label="Image file"]').setInputFiles({
    name,
    mimeType: "image/webp",
    buffer: await readFile(fixturePhoto),
  });
  await expect(
    editor.getByRole("img", { name: "Selected image preview" }),
  ).toBeVisible();
}

const analysisPath = "/api/entries/image/analyze";

test("reviews individual Smart Add suggestions and keeps the draft after a failed save", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await cabinetFixture(page, {
    seedCabinets: { Workshop: ["References"] },
    failImageSaveOnce: true,
    expectedImageName: "shelf-sketch.webp",
  });
  let requests = 0;
  const saves: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/entries/image"
    )
      saves.push(request.postData() ?? "");
  });
  await page.route("**" + analysisPath, async (route) => {
    requests++;
    const request = route.request();
    expect(request.headers().authorization).toMatch(/^Bearer /);
    expect(request.postData()).toContain('name="image"');
    expect(request.postData()).not.toContain('name="shelfId"');
    await route.fulfill({
      json: {
        suggestions: {
          title: "AI shelf title",
          category: "Suggested category",
          tags: ["Wood", "Measurements"],
          summary: "A sketch for a shelf.",
          extractedText: "Cut width 60 cm.",
        },
      },
    });
  });
  const editor = await openSmartAddEditor(page, false);
  await expect(editor.getByRole("heading", { name: "Add an image" })).toHaveCSS(
    "color",
    await editor.evaluate((dialog) => getComputedStyle(dialog).color),
  );
  await selectAnalysisImage(editor, "shelf-sketch.webp");
  const title = editor.getByRole("textbox", { name: "Title", exact: true });
  const description = editor.getByRole("textbox", { name: /Description/ });
  await title.fill("My draft title");
  await description.fill("D".repeat(1991));
  await editor.getByText("Category and tags", { exact: true }).click();
  const category = editor.getByRole("textbox", {
    name: "Category",
    exact: true,
  });
  const tags = editor.getByRole("textbox", { name: "Tags", exact: true });
  await category.fill("My category");
  await tags.fill("Wood, Projects");
  expect(requests).toBe(0);

  const analyze = editor.getByRole("button", {
    name: "Analyze image",
    exact: true,
  });
  await expect(analyze).toHaveAccessibleDescription(
    /sends this image to Google Gemini.*sample images without personal or confidential information/i,
  );
  await analyze.click();
  await expect(
    editor.getByRole("heading", { name: "Review suggestions" }),
  ).toBeVisible();
  expect(requests).toBe(1);
  expect(saves).toHaveLength(0);
  await expect(title).toHaveValue("My draft title");
  await expect(category).toHaveValue("My category");
  const review = editor.getByRole("region", { name: "Smart Add" });
  const expand = (label: string) =>
    review.locator("summary").getByText(label, { exact: true }).click();

  await expand("Title");
  await review
    .getByRole("textbox", { name: "Suggested title" })
    .fill("My edited shelf title");
  await review.getByRole("button", { name: "Use title" }).click();
  await expect(title).toHaveValue("My edited shelf title");
  await expand("Category");
  await review.getByRole("button", { name: "Discard category" }).click();
  await expect(category).toHaveValue("My category");
  await expand("Tags");
  await review.getByRole("button", { name: "Add tags" }).click();
  await expect(tags).toHaveValue("Wood, Projects, Measurements");

  await expand("Summary");
  await review.getByRole("button", { name: "Add summary" }).click();
  await expect(review.getByRole("alert")).toContainText("2,000 characters");
  await expect(description).toHaveValue("D".repeat(1991));
  await description.fill("Original note.");
  await review.getByRole("button", { name: "Add summary" }).click();
  await expand("Extracted text");
  await review.getByRole("button", { name: "Add extracted text" }).click();
  const draft = "Original note.\n\nA sketch for a shelf.\n\nCut width 60 cm.";
  await expect(description).toHaveValue(draft);
  expect(saves).toHaveLength(0);

  const save = editor.getByRole("button", { name: "Save image" });
  await save.click();
  await expect(editor.getByRole("alert")).toContainText(
    "Image storage is unavailable",
  );
  await expect(description).toHaveValue(draft);
  await expect(title).toHaveValue("My edited shelf title");
  await save.click();
  await expect(page.getByText("Image saved.", { exact: true })).toBeVisible();
  expect(saves).toHaveLength(2);
  expect(saves[1]).toContain("My edited shelf title");
  expect(saves[1]).toContain("Cut width 60 cm.");
  expect(saves[1]).toContain('"tags":["Wood","Projects","Measurements"]');
  expect(saves[1]).not.toContain("Suggested category");
});

test("keeps mobile manual save available after image replacement, timeout, and empty analysis", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await cabinetFixture(page, {
    seedCabinets: { Workshop: ["References"] },
    expectedImageName: "replacement.webp",
  });
  let releaseFirst = () => {};
  const first = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  let attempts = 0;
  await page.route("**" + analysisPath, async (route) => {
    attempts++;
    if (attempts === 1) {
      await first;
      await route.fulfill({
        json: {
          suggestions: {
            title: "Old file title",
            category: null,
            tags: [],
            extractedText: null,
            summary: null,
          },
        },
      });
    } else if (attempts === 2) {
      await route.fulfill({
        status: 504,
        json: {
          error: {
            message: "Image analysis timed out. You can still save manually.",
          },
        },
      });
    } else {
      await route.fulfill({ json: { suggestions: null } });
    }
  });
  const editor = await openSmartAddEditor(page, true);
  const title = editor.getByRole("textbox", { name: "Title", exact: true });
  await title.fill("Manual title");
  const analyze = editor.getByRole("button", {
    name: "Analyze image",
    exact: true,
  });
  const save = editor.getByRole("button", { name: "Save image", exact: true });

  try {
    await selectAnalysisImage(editor, "first.webp");
    await analyze.click();
    await expect(editor.getByRole("status")).toContainText("Analyzing image");
    await expect.poll(() => attempts).toBe(1);
    await expect(save).toBeEnabled();
    await selectAnalysisImage(editor, "replacement.webp");
    await expect(
      editor.getByText("replacement.webp", { exact: true }),
    ).toBeVisible();
    await expect(
      editor.getByText("Analyzing image", { exact: false }),
    ).toHaveCount(0);
  } finally {
    releaseFirst();
  }
  await analyze.click();
  await expect(editor.getByRole("alert")).toContainText(
    "Image analysis timed out",
  );
  await expect(title).toHaveValue("Manual title");
  await editor.getByRole("button", { name: "Retry analysis" }).click();
  await expect(editor.getByRole("status")).toHaveText(
    "No suggestions were found. You can save manually.",
  );
  await expect(editor.getByText("Old file title", { exact: true })).toHaveCount(
    0,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await save.click();
  await expect(page.getByText("Image saved.", { exact: true })).toBeVisible();
});

test("adds, classifies, filters, and moves an entry from the shelf menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await cabinetFixture(page);
  await login(page);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = (name: string) =>
    page.getByRole("dialog", { name, exact: true });
  async function createCabinet(cabinet: string, ...shelves: string[]) {
    await button("Create cabinet").click();
    await dialog("Create cabinet")
      .getByRole("textbox", { name: "Cabinet name" })
      .fill(cabinet);
    await dialog("Create cabinet")
      .getByRole("button", { name: "Create cabinet" })
      .click();
    await page.getByRole("link", { name: cabinet, exact: true }).click();
    await button("Open cabinet").click();
    for (const shelf of shelves) {
      await button("Add shelf").click();
      await dialog("Add shelf")
        .getByRole("textbox", { name: "Shelf name" })
        .fill(shelf);
      await dialog("Add shelf")
        .getByRole("button", { name: "Add shelf" })
        .click();
      await expect(dialog("Add shelf")).toHaveCount(0);
    }
  }
  const chooseShelf = (name: string) =>
    page
      .locator('.cabinet-scene[data-variant="showcase"]')
      .getByRole("button", { name: `View shelf ${name}`, exact: true })
      .click();
  await createCabinet("Archive", "Ideas");
  await page.getByRole("link", { name: "Your cabinets", exact: true }).click();
  await createCabinet("Workshop", "Inbox");
  await chooseShelf("Inbox");
  await addShelfEntry(dialog("Inbox"), "Note");
  const add = dialog("Add note");
  await add.getByRole("textbox", { name: "Title" }).fill("Cabinet sketch");
  await add
    .getByRole("textbox", { name: "Note body" })
    .fill("Keep the second sketch.");
  await add.getByRole("button", { name: "Save note" }).click();
  await expect(
    dialog("Inbox").getByRole("heading", { name: "Cabinet sketch" }),
  ).toBeVisible();

  await openEntryActions(page, "Cabinet sketch");
  await button("Organize Cabinet sketch").click();
  const organizer = dialog("Organize Cabinet sketch");
  await organizer.getByLabel("Category", { exact: true }).fill("Projects");
  await organizer
    .getByLabel("Tags", { exact: true })
    .fill("Furniture, Sketches");
  await organizer.getByRole("button", { name: "Save labels" }).click();
  await expect(
    dialog("Inbox").getByRole("list", { name: "Category and tags" }),
  ).toContainText("Projects");

  const typePicker = dialog("Inbox").getByRole("combobox", {
    name: "Entry type",
  });
  await expect(typePicker).toHaveValue("note");
  await typePicker.selectOption({ label: "Links" });
  await expect(
    dialog("Inbox").getByRole("heading", { name: "Cabinet sketch" }),
  ).toHaveCount(0);
  await typePicker.selectOption({ label: "Notes" });
  await expect(typePicker).toHaveValue("note");
  const filters = dialog("Inbox").getByLabel("Filters", { exact: true });
  await filters.click();
  const categoryField = dialog("Inbox").getByRole("combobox", {
    name: "Category filter",
    exact: true,
  });
  const tagField = dialog("Inbox").getByRole("combobox", {
    name: "Tag filter",
    exact: true,
  });
  await categoryField.selectOption({ label: "Projects" });
  await tagField.selectOption({ label: "Sketches" });
  expect((await tagField.boundingBox())?.x).toBeGreaterThan(
    (await categoryField.boundingBox())?.x ?? 0,
  );
  const removeTag = button("Remove tag filter Sketches");
  await expect(removeTag).toBeVisible();
  await removeTag.click();
  await expect(removeTag).toHaveCount(0);
  await expect(filters).toBeFocused();
  await tagField.selectOption({ label: "Sketches" });
  await tagField.press("Escape");
  await expect(filters).toBeFocused();
  await expect(tagField).toBeHidden();
  await expect(button("Remove category filter Projects")).toBeVisible();
  await expect(removeTag).toBeVisible();
  await expect(
    dialog("Inbox").getByRole("heading", { name: "Cabinet sketch" }),
  ).toBeVisible();

  const actions = page.getByLabel("Actions for Cabinet sketch");
  await openEntryActions(page, "Cabinet sketch");
  await actions.press("Escape");
  await expect(actions).toBeFocused();
  await expect(button("Organize Cabinet sketch")).toBeHidden();
  await openEntryActions(page, "Cabinet sketch");
  await button("Organize Cabinet sketch").click();
  await organizer
    .getByRole("button", { name: "Move to another shelf" })
    .click();
  await organizer
    .getByLabel("Destination cabinet")
    .selectOption({ label: "Archive" });
  await organizer
    .getByLabel("Destination shelf")
    .selectOption({ label: "Ideas" });
  await organizer.getByRole("button", { name: "Move entry" }).click();
  await expect(
    dialog("Inbox").getByText("Cabinet sketch moved to the selected shelf."),
  ).toBeVisible();
  await expect(
    dialog("Inbox").getByRole("heading", { name: "Cabinet sketch" }),
  ).toHaveCount(0);
  await expect(
    dialog("Inbox").getByText("No notes match these filters"),
  ).toBeVisible();
  await dialog("Inbox")
    .getByRole("button", { name: "Back to cabinet" })
    .click();
  await page.getByRole("link", { name: "Your cabinets", exact: true }).click();
  await page.getByRole("link", { name: "Archive", exact: true }).click();
  await button("Open cabinet").click();
  await chooseShelf("Ideas");
  await expect(
    dialog("Ideas").getByRole("heading", { name: "Cabinet sketch" }),
  ).toBeVisible();
  await expect(
    dialog("Ideas").getByRole("list", { name: "Category and tags" }),
  ).toContainText("Sketches");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole("heading", { name: "Cabinet sketch" }),
  ).toBeVisible();
  await openEntryActions(page, "Cabinet sketch");
  await button("Organize Cabinet sketch").click();
  await expect(organizer.getByLabel("Category", { exact: true })).toHaveValue(
    "Projects",
  );
  await expect(organizer.locator("time")).toHaveCount(2);
});
