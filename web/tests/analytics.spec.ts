import { expect, test } from "@playwright/test";
import type { AnalyticsSummary } from "../src/analytics/analytics-api";
import { emptyAnalytics, mockAuth, submitLogin } from "./auth-fixture";

const timestamp = "2026-01-01T00:00:00.000Z";
const cabinet = {
  id: "cabinet-analytics",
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
  id: "shelf-analytics",
  cabinetId: cabinet.id,
  name: "Reference shelf",
  position: 0,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const note = {
  id: "note-analytics",
  shelfId: shelf.id,
  type: "note",
  title: "Workshop plans",
  description: "Ideas for the next build.",
  createdAt: timestamp,
  updatedAt: timestamp,
  trashedAt: null,
} as const;
const recent = {
  id: note.id,
  title: note.title,
  type: note.type,
  createdAt: timestamp,
  cabinetId: cabinet.id,
  cabinetName: cabinet.name,
  shelfId: shelf.id,
  shelfName: shelf.name,
};

test("shows exact counts and opens recent entries, reusing and invalidating the summary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { jwt } = await mockAuth(page);
  let requests = 0;
  let noteTrashed = false;
  const categories = [
    "Workshop ideas",
    "Books",
    "Projects",
    "DIY",
    "Supplies",
    "Reference",
  ];
  const booksCategoryId = "12345678-2222-4333-8444-000000000001";
  await page.route("**/api/analytics/summary", (route) => {
    expect(route.request().headers().authorization).toBe("Bearer " + jwt);
    requests += 1;
    const summary: AnalyticsSummary = {
      totals: { cabinets: 1, shelves: 2, entries: noteTrashed ? 6 : 7 },
      byType: emptyAnalytics.byType.map(({ type }) => ({
        type,
        count:
          type === "note" ? (noteTrashed ? 5 : 6) : type === "bookmark" ? 1 : 0,
      })),
      byCategory: [
        ...categories
          .map((name, index) => ({
            categoryId:
              "12345678-2222-4333-8444-" + String(index).padStart(12, "0"),
            name,
            count: 1,
          }))
          .slice(noteTrashed ? 1 : 0),
        { categoryId: null, name: "Uncategorized", count: 1 },
      ],
      recentEntries: [
        ...(noteTrashed ? [] : [recent]),
        ...Array.from({ length: noteTrashed ? 5 : 4 }, (_, index) => ({
          ...recent,
          id: "note-" + index,
          title: "Older note " + (index + 1),
        })),
      ],
    };
    return route.fulfill({ json: summary });
  });
  await page.route(/\/api\/cabinets\?/, (route) =>
    route.fulfill({ json: { items: [cabinet], nextOffset: null } }),
  );
  await page.route("**/api/cabinets/" + cabinet.id, (route) =>
    route.fulfill({ json: cabinet }),
  );
  await page.route("**/api/cabinets/" + cabinet.id + "/photo", (route) =>
    route.fulfill({ json: { photoUrl: null } }),
  );
  await page.route("**/api/cabinets/" + cabinet.id + "/shelves", (route) =>
    route.fulfill({ json: [shelf] }),
  );
  await page.route("**/api/shelves/" + shelf.id + "/objects", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(/\/api\/entries\?/, (route) =>
    route.fulfill({
      json: { items: noteTrashed ? [] : [note], nextOffset: null },
    }),
  );
  await page.route("**/api/entries/" + note.id, (route) => {
    if (route.request().method() === "DELETE") {
      noteTrashed = true;
      return route.fulfill({ status: 204 });
    }
    return noteTrashed
      ? route.fulfill({ status: 404 })
      : route.fulfill({ json: note });
  });

  await page.goto("/login");
  await submitLogin(page);
  const overview = page.getByRole("region", { name: "Collection overview" });
  await expect(overview.locator("dd")).toHaveText(["1", "2", "7"]);
  const byType = overview.getByRole("region", { name: "By entry type" });
  await expect(
    byType.getByRole("listitem").filter({ hasText: "Notes" }),
  ).toHaveText("Notes6");
  const byCategory = overview.getByRole("region", { name: "By category" });
  await expect(byCategory.getByText("Uncategorized")).toBeVisible();
  const categoryToggle = byCategory.locator("summary");
  await expect(categoryToggle).toHaveText("Show 1 more category", {
    useInnerText: true,
  });
  await categoryToggle.press("Enter");
  const remainingCategory = byCategory.getByText("Reference", { exact: true });
  await expect(remainingCategory).toBeVisible();
  await expect(categoryToggle).toHaveText("Hide 1 more category", {
    useInnerText: true,
  });
  await categoryToggle.press("Enter");
  await expect(remainingCategory).toBeHidden();
  const recentList = overview.getByRole("region", { name: "Recently added" });
  await expect(recentList.getByRole("link")).toHaveCount(5);
  const firstLink = recentList.getByRole("link").first();
  await expect(firstLink).toContainText("Note · Workshop / Reference shelf");

  await firstLink.focus();
  await firstLink.press("Enter");
  await expect(page).toHaveURL(
    /shelf=shelf-analytics&entry=note-analytics&type=note/,
  );
  const noteRow = page.locator('[data-entry-id="note-analytics"]');
  await expect(noteRow).toBeFocused();
  const cachedRequests = requests;
  await page.goBack();
  await expect(firstLink).toContainText(note.title);
  expect(requests).toBe(cachedRequests);

  await firstLink.click();
  await noteRow.getByLabel("Actions for " + note.title).click();
  await noteRow
    .getByRole("button", { name: "Move " + note.title + " to Trash" })
    .click();
  await page
    .getByRole("dialog", { name: "Move " + note.title + " to Trash?" })
    .getByRole("button", { name: "Move to Trash", exact: true })
    .click();
  await expect(page.getByText(note.title + " moved to Trash.")).toBeVisible();
  await page.goBack();
  await expect(overview.locator("dd")).toHaveText(["1", "2", "6"]);
  await expect(
    recentList.getByRole("link", { name: /Workshop plans/ }),
  ).toHaveCount(0);
  expect(requests).toBeGreaterThan(cachedRequests);

  let searchQuery: URLSearchParams | undefined;
  await page.route("**/api/entries/search?*", (route) => {
    searchQuery = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { items: [], nextOffset: null } });
  });
  await page.route("**/api/entries/classification", (route) =>
    route.fulfill({
      json: {
        categories: [{ id: booksCategoryId, name: "Books" }],
        tags: [],
      },
    }),
  );

  await byType.getByRole("link", { name: /Notes/ }).press("Enter");
  await expect(page).toHaveURL(/\/search\?type=note$/);
  await expect.poll(() => searchQuery?.get("type")).toBe("note");
  await expect(
    page.getByRole("button", { name: "Remove type filter: Notes" }),
  ).toBeVisible();
  await page.goBack();
  await byCategory.getByRole("link", { name: /Books/ }).click();
  await expect.poll(() => searchQuery?.get("categoryId")).toBe(booksCategoryId);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Search results" }),
  ).toBeVisible();
  await expect.poll(() => searchQuery?.get("categoryId")).toBe(booksCategoryId);
  await page
    .getByRole("button", { name: "Remove category filter: Books" })
    .click();
  await expect(page).toHaveURL(/\/search$/);
});

test("keeps cabinets available during loading and recovery on narrow dark mode", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await mockAuth(page);
  let releaseResponse!: () => void;
  const response = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  let attempts = 0;
  await page.route("**/api/analytics/summary", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await response;
      return route.fulfill({ status: 503 });
    }
    return route.fulfill({ json: emptyAnalytics });
  });

  await page.goto("/login");
  await submitLogin(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const overview = page.getByRole("region", { name: "Collection overview" });
  try {
    await expect(overview.getByRole("status")).toHaveText(
      "Loading your collection…",
    );
    await expect(
      page.getByRole("button", { name: "Create cabinet" }),
    ).toBeEnabled();
  } finally {
    releaseResponse();
  }
  await expect(overview.getByRole("alert")).toHaveText(
    "Couldn’t load your collection overview.",
  );
  await overview.getByRole("button", { name: "Try again" }).press("Enter");
  await expect(overview.locator("dd")).toHaveText(["0", "0", "0"]);
  await expect(overview.getByText(/Nothing saved yet/)).toBeVisible();
  const overflow = await overview.evaluate(
    (panel) => panel.scrollWidth > panel.clientWidth,
  );
  expect(overflow).toBe(false);
});
