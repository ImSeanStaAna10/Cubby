import { expect, test } from "@playwright/test";

import { signIntoDashboard } from "./auth-fixture";

for (const width of [320, 768]) {
  test(`keeps Dashboard controls usable at ${width}px with reduced motion`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIntoDashboard(page);

    const wave = page.getByRole("button", { name: "Wave to Cubby" });
    await wave.focus();
    await expect(wave).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("Cubby waves back!", { exact: true }),
    ).toBeVisible();
    await expect(wave).toBeFocused();
    expect(
      await page
        .locator(".dashboard-scene")
        .evaluate((scene) => scene.getAnimations({ subtree: true }).length),
    ).toBe(0);

    const editProfile = page.getByRole("link", { name: "Edit profile" });
    await expect(editProfile).toBeInViewport();
    await editProfile.click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(
      page.getByRole("textbox", { name: "Display name" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await nav.getByRole("link", { name: "Dashboard" }).click();
    await page.getByRole("link", { name: "Open profile settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });
}
