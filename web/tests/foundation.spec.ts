import { expect, test } from "@playwright/test";
import { signIntoDashboard } from "./auth-fixture";

test("navigates desktop screens and preserves the theme within the tab", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIntoDashboard(page);
  await page.goto("/");
  await expect(page).toHaveTitle("Cabinet room · Cubby");
  await expect(
    page.getByRole("heading", { name: "Your cabinets" }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Cubby and your character" }),
  ).toBeVisible();
  await expect(page.locator(".mascot-frame img")).toHaveJSProperty(
    "complete",
    true,
  );
  await expect
    .poll(() =>
      page
        .locator(".mascot-frame img")
        .evaluate((image) =>
          image instanceof HTMLImageElement ? image.naturalWidth : 0,
        ),
    )
    .toBeGreaterThan(0);

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(
    navigation.getByRole("link", { name: "Settings" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();

  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await navigation.getByRole("link", { name: "Room" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("provides bottom navigation and usable theme controls on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await signIntoDashboard(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navigation).toHaveCSS("position", "fixed");
  const bounds = await navigation.boundingBox();
  expect(bounds?.y).toBeGreaterThan(720);

  await navigation.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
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
  const toggle = page.getByRole("button", { name: "Switch to dark mode" });
  await expect(toggle).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveCSS("outline-style", "solid");
  await expect(toggle).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
