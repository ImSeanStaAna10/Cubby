import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { signIntoDashboard } from "./auth-fixture";

function worldArtwork(page: Page) {
  return page.evaluate(
    () => getComputedStyle(document.body, "::before").backgroundImage,
  );
}

test("navigates desktop screens and preserves the theme within the tab", async ({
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
    512,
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
