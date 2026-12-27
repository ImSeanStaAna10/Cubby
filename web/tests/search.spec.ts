import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mockAuth, submitLogin } from "./auth-fixture";

const timestamp = "2026-01-01T00:00:00.000Z";
const cabinet = {
  id: "cabinet-search",
  name: "Workshop",
  color: "#eb843d",
  icon: "book",
  finish: "painted",
  stickers: [],
  trashedAt: null,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const shelf = {
  id: "shelf-reference",
  cabinetId: cabinet.id,
  name: "Reference shelf",
  position: 0,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const target = {
  id: "note-second-page",
  shelfId: shelf.id,
  type: "note",
  title: "SQL field notes",
  description: "Join examples and migration notes.",
  createdAt: timestamp,
  updatedAt: timestamp,
  trashedAt: null,
};
const summary = {
  id: target.id,
  title: target.title,
  type: target.type,
  createdAt: target.createdAt,
  descriptionExcerpt: target.description,
  cabinetId: cabinet.id,
  cabinetName: cabinet.name,
  shelfId: shelf.id,
  shelfName: shelf.name,
};

async function mockSearchDestinations(page: Page) {
  const otherCabinet = { ...cabinet, id: "cabinet-other", name: "Archive" };
  await page.route(/\/api\/cabinets\?/, (route) =>
    route.fulfill({
      json: { items: [cabinet, otherCabinet], nextOffset: null },
    }),
  );
  await page.route(`**/api/cabinets/${cabinet.id}`, (route) =>
    route.fulfill({ json: cabinet }),
  );
  await page.route(`**/api/cabinets/${cabinet.id}/photo`, (route) =>
    route.fulfill({ json: { photoUrl: null } }),
  );
  await page.route(`**/api/cabinets/${cabinet.id}/shelves`, (route) =>
    route.fulfill({ json: [shelf] }),
  );
  await page.route(`**/api/cabinets/${otherCabinet.id}/shelves`, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(`**/api/shelves/${shelf.id}/objects`, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/api/entries/classification", (route) =>
    route.fulfill({
      json: {
        categories: [{ id: "category-study", name: "Study" }],
        tags: [{ id: "tag-sql", name: "SQL" }],
      },
    }),
  );
  return otherCabinet;
}

async function openFixtureDashboard(page: Page) {
  await mockAuth(page);
  const archive = await mockSearchDestinations(page);
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  return archive;
}

test("search is protected", async ({ page }) => {
  await mockAuth(page);
  await page.goto("/search");
  await expect(page).toHaveURL(/\/login$/);
});

test("searches with the keyboard, caches pages and opens a result past the first shelf page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openFixtureDashboard(page);
  const requests: URLSearchParams[] = [];
  let details = 0;
  let title = target.title;
  await page.route("**/api/entries/search?*", (route) => {
    expect(route.request().headers().authorization).toMatch(/^Bearer /);
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const firstPage = params.get("offset") === "0";
    return route.fulfill({
      json: {
        items: firstPage
          ? [{ ...summary, id: "note-first-page", title: "SQL starter" }]
          : [{ ...summary, title }],
        nextOffset: firstPage && params.get("q") ? 30 : null,
      },
    });
  });
  await page.route(/\/api\/entries\?/, (route) =>
    route.fulfill({
      json: {
        items: [{ ...target, id: "note-first-page", title: "SQL starter" }],
        nextOffset: 30,
      },
    }),
  );
  await page.route(`**/api/entries/${target.id}`, (route) => {
    if (route.request().method() === "PATCH") {
      title = route.request().postDataJSON().title;
    } else {
      details++;
    }
    return route.fulfill({ json: { ...target, title } });
  });

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Search" })
    .click();
  await expect(page).toHaveTitle("Search · Cubby");
  await expect(page.getByRole("link", { name: /SQL starter/ })).toBeVisible();
  const query = page.getByRole("searchbox");
  await expect(query).toBeFocused();
  await query.fill("a".repeat(161));
  await query.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "Enter up to 160 search characters.",
  );
  await query.fill("  sql  ");
  expect(requests).toHaveLength(1);
  await query.press("Enter");
  await expect.poll(() => requests.at(-1)?.get("q")).toBe("sql");
  await page.getByRole("button", { name: "Next" }).click();
  const result = page.getByRole("link", { name: /SQL field notes/ });
  await expect(result).toContainText("Workshop / Reference shelf");
  await expect(result).toContainText(target.description);
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  const requestsAfterPaging = requests.length;
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByRole("link", { name: /SQL starter/ })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(result).toBeVisible();
  expect(requests).toHaveLength(requestsAfterPaging);

  await result.focus();
  await result.press("Enter");
  await expect(page).toHaveURL(
    /shelf=shelf-reference&entry=note-second-page&type=note/,
  );
  const row = page.locator(`[data-entry-id="${target.id}"]`);
  await expect(row).toBeFocused();
  await expect(row).toContainText(target.title);
  expect(details).toBe(1);
  await page.goBack();
  await expect(query).toHaveValue("sql");
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  expect(requests).toHaveLength(requestsAfterPaging);

  await result.click();
  await row.getByLabel(`Actions for ${target.title}`).click();
  await row.getByRole("button", { name: `Edit ${target.title}` }).click();
  const editor = page.getByRole("dialog", { name: "Edit note" });
  await editor
    .getByLabel("Title", { exact: true })
    .fill("SQL field notes updated");
  await editor.getByRole("button", { name: "Save note" }).click();
  await expect(row).toContainText("SQL field notes updated");
  await page.goBack();
  await expect(
    page.getByRole("link", { name: /SQL field notes updated/ }),
  ).toBeVisible();
  expect(requests.length).toBeGreaterThan(requestsAfterPaging);

  await page.getByLabel("Sort by").selectOption("oldest");
  await expect.poll(() => requests.at(-1)?.get("sort")).toBe("oldest");
  expect(requests.at(-1)?.get("offset")).toBe("0");
});

test("mobile filters combine, clear the old shelf and survive search errors", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const archive = await openFixtureDashboard(page);
  const requests: URLSearchParams[] = [];
  let failed = false;
  await page.route("**/api/entries/search?*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    if (params.get("q") === "missing" && !failed) {
      failed = true;
      return route.fulfill({
        status: 500,
        json: { error: { message: "Fixture outage" } },
      });
    }
    return route.fulfill({
      json: { items: params.get("q") ? [] : [summary], nextOffset: null },
    });
  });

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Search" })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const toggle = page.getByRole("button", { name: /^Filters/ });
  const field = (name: string) =>
    page.getByRole("combobox", { name, exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(field("Shelf")).toBeDisabled();
  await field("Cabinet").selectOption(cabinet.id);
  await field("Shelf").selectOption(shelf.id);
  await field("Entry type").selectOption("note");
  await field("Category").selectOption("category-study");
  await field("Tag").selectOption("tag-sql");
  await expect
    .poll(() => Object.fromEntries(requests.at(-1) ?? []))
    .toMatchObject({
      cabinetId: cabinet.id,
      shelfId: shelf.id,
      categoryId: "category-study",
      tagId: "tag-sql",
      type: "note",
      offset: "0",
    });
  await field("Cabinet").selectOption(archive.id);
  await expect(field("Shelf")).toHaveValue("");
  await expect.poll(() => requests.at(-1)?.get("cabinetId")).toBe(archive.id);
  expect(requests.at(-1)?.has("shelfId")).toBe(false);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const query = page.getByRole("searchbox");
  await query.fill("missing");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Could not load search results.",
  );
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByText("No matching entries", { exact: true }),
  ).toBeVisible();
  await expect(query).toHaveValue("missing");
  await expect(toggle).toHaveText("Filters (4)");
  await toggle.click();
  await expect(field("Tag")).toHaveValue("tag-sql");
  await expect(field("Cabinet")).toHaveValue(archive.id);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(toggle).toHaveText("Filters");
  await expect(query).toHaveValue("missing");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
