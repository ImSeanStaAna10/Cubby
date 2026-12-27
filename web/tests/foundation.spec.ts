import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { mockAuth, signIntoDashboard, submitLogin } from "./auth-fixture";

function worldArtwork(page: Page) {
  return page.evaluate(
    () => getComputedStyle(document.body, "::before").backgroundImage,
  );
}

test("navigates desktop screens and preserves the theme after reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIntoDashboard(page);
  await page.goto("/");
  await expect
    .poll(() => worldArtwork(page))
    .toMatch(/cubby-farm-day(?!-mobile)/);
  await expect(page).toHaveTitle("Cabinet room · Cubby");
  await expect(
    page.getByRole("heading", { name: "Your cabinets" }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Cubby and your character" }),
  ).toBeVisible();
  await expect(page.locator(".dashboard-scene-cubby img")).toHaveJSProperty(
    "naturalWidth",
    320,
  );

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const header = page.getByRole("banner");
  const themeSwitch = header.getByRole("button", { name: /Switch to .* mode/ });
  await expect(themeSwitch).toHaveCount(1);
  await navigation.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(
    navigation.getByRole("link", { name: "Settings" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
  await expect(themeSwitch).toBeVisible();
  await expect(page.locator(".preview-light")).toHaveCSS(
    "background-image",
    /cubby-farm-day-mobile/,
  );
  await expect(page.locator(".preview-dark")).toHaveCSS(
    "background-image",
    /cubby-farm-night-mobile/,
  );

  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(themeSwitch.locator("svg")).toHaveCSS(
    "animation-name",
    "theme-icon-turn",
  );
  await navigation.getByRole("link", { name: "Room" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect
    .poll(() => worldArtwork(page))
    .toMatch(/cubby-farm-night(?!-mobile)/);
});

test("provides bottom navigation and usable theme controls on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await signIntoDashboard(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect
    .poll(() => worldArtwork(page))
    .toContain("cubby-farm-night-mobile");

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navigation).toHaveCSS("position", "fixed");
  const bounds = await navigation.boundingBox();
  expect(bounds?.y).toBeGreaterThan(720);

  await navigation.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
  const windowArtwork = () =>
    page
      .locator(".scenic-header")
      .evaluate(
        (header) => getComputedStyle(header, "::before").backgroundImage,
      );
  await expect.poll(windowArtwork).toContain("cubby-farm-night-mobile");
  const switchTheme = page.getByRole("button", { name: /Switch to .* mode/ });
  await expect(switchTheme).toBeInViewport({ ratio: 1 });
  await switchTheme.click();
  await expect(switchTheme.locator("svg")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".workshop-banner")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
  await expect
    .poll(() => worldArtwork(page))
    .toContain("cubby-farm-day-mobile");
  await expect.poll(windowArtwork).toContain("cubby-farm-day-mobile");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("supports a visible keyboard focus and skip link", async ({ page }) => {
  await signIntoDashboard(page);
  await page.goto("/");
  const skipLink = page.getByRole("link", { name: "Skip to content" });
  await expect(skipLink).toBeAttached();
  await page.keyboard.press("Tab");
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Settings" }).focus();
  await page.keyboard.press("Tab");
  const toggle = page.getByRole("button", { name: "Switch to dark mode" });
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveCSS("outline-style", "solid");
  await expect(toggle).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("follows the device theme until a choice, then remembers it for the next visit", async ({
  page,
  context,
}) => {
  await mockAuth(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();

  const nextVisit = await context.newPage();
  await nextVisit.emulateMedia({ colorScheme: "light" });
  // Hold the app back to check the theme that the first paint uses.
  await nextVisit.route(/\/assets\/index-.*\.js$/, () => {});
  await nextVisit.goto("/login", { waitUntil: "commit" });
  await expect(nextVisit.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(nextVisit.locator("#root")).toBeEmpty();
  await expect(nextVisit.locator("html")).toHaveCSS(
    "background-color",
    "rgb(17, 25, 42)",
  );
});

test("styles the avatar and entry labels when Search or Trash opens directly", async ({
  page,
}) => {
  await signIntoDashboard(page);
  await page.route(/\/api\/entries\/(search|classification)/, (route) =>
    route.fulfill({
      json: route.request().url().includes("search")
        ? { items: [], nextOffset: null }
        : { categories: [], tags: [] },
    }),
  );
  await page.route(/\/api\/cabinets\/trash/, (route) =>
    route.fulfill({ json: { items: [], nextOffset: null } }),
  );
  await page.route(/\/api\/entries\/trash/, (route) => {
    const type = new URL(route.request().url()).searchParams.get("type");
    const timestamp = "2026-01-01T00:00:00.000Z";
    const note = {
      id: "trashed-note",
      shelfId: "shelf",
      type: "note",
      title: "Packing list",
      description: "Socks",
      category: { id: "travel", name: "Travel" },
      tags: [{ id: "gear", name: "gear" }],
      createdAt: timestamp,
      updatedAt: timestamp,
      trashedAt: timestamp,
    };
    return route.fulfill({
      json: { items: type === "note" ? [note] : [], nextOffset: null },
    });
  });
  const avatar = page.locator(".shell-profile .profile-avatar");

  await page.goto("/search");
  await expect(
    page.getByRole("heading", { name: "Search your collection" }),
  ).toBeVisible();
  await expect(avatar).toHaveCSS("border-radius", "50%");
  await expect(page.getByRole("searchbox")).toBeFocused();

  await page.goto("/trash");
  const labels = page.getByRole("list", { name: "Category and tags" });
  await expect(labels).toHaveText("Travelgear");
  await expect(labels).toHaveCSS("display", "flex");
  await expect(avatar).toHaveCSS("border-radius", "50%");
});

test("explains a request that keeps the workspace waiting", async ({
  page,
}) => {
  await page.clock.install();
  await mockAuth(page);
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route("**/api/analytics/summary", async (route) => {
    await answered;
    await route.fallback();
  });
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  const notice = page.getByText(/Cubby can need up to a minute to wake up/);
  await expect(notice).toHaveCount(0);
  await page.clock.fastForward(5000);
  await expect(notice).toBeVisible();
  answer();
  await expect(page.getByText(/Nothing saved yet/)).toBeVisible();
  await expect(notice).toHaveCount(0);
});
