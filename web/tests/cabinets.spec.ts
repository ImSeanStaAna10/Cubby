import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type {
  Cabinet,
  CabinetFields,
  Shelf,
} from "../src/cabinets/cabinets-api";
import { mockAuth, submitLogin } from "./auth-fixture";

const fixturePhoto = new URL(
  "../src/assets/cubby-cabinet.webp",
  import.meta.url,
);
const fixturePhotoOrigin = "https://cubby-cabinet-photos.test";

async function cabinetFixture(
  page: Page,
  options: { failListOnce?: boolean; failCreateOnce?: boolean } = {},
) {
  const { jwt } = await mockAuth(page);
  const cabinets = new Map<string, Cabinet>();
  const shelves = new Map<string, Shelf>();
  const photos = new Map<string, string>();
  const timestamps = {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const listShelves = (cabinetId: string) =>
    [...shelves.values()]
      .filter((shelf) => shelf.cabinetId === cabinetId)
      .sort((first, second) => first.position - second.position);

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
      if (method === "PATCH") {
        shelf.name = request.postDataJSON().name;
        return route.fulfill({ json: shelf });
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
      if (!id && options.failListOnce) {
        options.failListOnce = false;
        return fail(503);
      }
      const offset = Number(url.searchParams.get("offset") ?? "0");
      const items = [...cabinets.values()].filter(({ trashedAt }) =>
        id === "trash" ? trashedAt !== null : trashedAt === null,
      );
      return route.fulfill({
        json: {
          items: items.slice(offset, offset + 30),
          nextOffset: items.length > offset + 30 ? offset + 30 : null,
        },
      });
    }

    if (id === "trash") {
      const cabinet = cabinets.get(action ?? "");
      if (!cabinet?.trashedAt) return fail(404);
      if (method === "POST" && subAction === "restore") {
        cabinet.trashedAt = null;
        return route.fulfill({ json: cabinet });
      }
      expect(method).toBe("DELETE");
      expect(url.searchParams.get("confirm")).toBe("true");
      cabinets.delete(cabinet.id);
      photos.delete(cabinet.id);
      listShelves(cabinet.id).forEach((shelf) => shelves.delete(shelf.id));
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
    await cabinetFixture(page);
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
    await page.getByRole("button", { name: "Rename To read" }).click();
    await dialog.getByRole("textbox", { name: "Shelf name" }).fill("Read next");
    await dialog.getByRole("button", { name: "Save name" }).click();
    const move = page.getByRole("button", { name: "Move Read next up" });
    await move.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Shelf order saved.")).toBeVisible();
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
    await expect(page).toHaveURL(/\/trash$/);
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
  await cabinetFixture(page, { failListOnce: true, failCreateOnce: true });
  await login(page);
  await expect(page.getByRole("alert")).toHaveText(
    "Could not load your cabinets.",
  );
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

  const edit = page.getByRole("button", { name: "Edit cabinet" });
  await edit.click();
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
  const showcase = page.locator('.cabinet-scene[data-variant="showcase"]');
  await expect(showcase).toHaveAttribute("data-finish", "woodgrain");
  await expect(
    showcase.locator('[data-slot="top-left"][data-sticker="star"]'),
  ).toBeVisible();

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

  await page.getByRole("button", { name: "Change photo" }).click();
  await dialog.getByRole("button", { name: "Remove photo" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(framedPhoto).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Frame photo" })).toBeVisible();
});
