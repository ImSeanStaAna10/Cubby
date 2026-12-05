import { expect, test } from "@playwright/test";

import { signIntoDashboard } from "./auth-fixture";

test("switches between matching cottage scenes and downloads the mobile variant", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  const sceneRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/cubby-cottage")) {
      sceneRequests.push(request.url());
    }
  });

  await signIntoDashboard(page);
  const cottage = page.locator(".dashboard-cottage");
  const door = page.getByRole("link", { name: "Your cabinets", exact: true });
  const currentAsset = () =>
    cottage.evaluate((element) => {
      const image = element as HTMLImageElement;
      return image.complete ? image.currentSrc : "";
    });
  await expect.poll(currentAsset).toMatch(/cubby-cottage-mobile-/);
  expect(sceneRequests).toEqual([
    expect.stringMatching(/cubby-cottage-mobile-/),
  ]);
  const doorPosition = await door.boundingBox();

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(currentAsset).toMatch(/cubby-cottage-night-mobile-/);
  expect(await door.boundingBox()).toEqual(doorPosition);
  await page.reload();
  await expect.poll(currentAsset).toMatch(/cubby-cottage-night-mobile-/);
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect.poll(currentAsset).toMatch(/cubby-cottage-mobile-/);
});

for (const width of [320, 768]) {
  test(`keeps Dashboard controls usable at ${width}px with reduced motion`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIntoDashboard(page);

    await expect(page.locator(".dashboard-cottage")).toBeVisible();
    const door = page.getByRole("link", { name: "Your cabinets", exact: true });
    await door.press("Enter");
    await expect(page).toHaveURL(/\/dashboard#your-cabinets$/);
    await expect(
      page.getByRole("region", { name: "Your cabinets" }),
    ).toBeFocused();
    const guide = page.getByRole("navigation", {
      name: "Cabinet room shortcuts",
    });
    await guide
      .getByRole("link", { name: "Collection overview" })
      .press("Enter");
    await expect(
      page.getByRole("region", { name: "Collection overview" }),
    ).toBeFocused();

    const wave = page.getByRole("button", { name: "Wave to Cubby" });
    await wave.focus();
    await expect(wave).toBeFocused();
    const controlPosition = await wave.boundingBox();
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("Cubby waves back!", { exact: true }),
    ).toBeVisible();
    await expect(wave).toBeFocused();
    expect(await wave.boundingBox()).toEqual(controlPosition);
    expect(
      await page
        .locator(".dashboard-scene")
        .evaluate((scene) => scene.getAnimations({ subtree: true }).length),
    ).toBe(0);

    const editProfile = page.getByRole("link", { name: "Edit profile" });
    await expect(editProfile).toBeVisible();
    await editProfile.click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(
      page.getByRole("textbox", { name: "Display name" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await nav.getByRole("link", { name: "Room" }).click();
    await page.getByRole("link", { name: "Open profile settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });
}

test("animates Cubby and the profile character's wave on demand", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await signIntoDashboard(page);
  const scene = page.locator(".dashboard-scene");
  expect(
    await scene.evaluate(
      (element) => element.getAnimations({ subtree: true }).length,
    ),
  ).toBe(0);

  const activeAnimations = await scene.evaluate((element) => {
    const wave =
      element.parentElement?.querySelector<HTMLButtonElement>(
        ".dashboard-wave",
      );
    wave?.click();
    return [
      ".dashboard-scene-cubby",
      ".dashboard-friend",
      ".dashboard-friend-arm",
    ].map(
      (selector) => element.querySelector(selector)?.getAnimations().length,
    );
  });

  expect(activeAnimations).toEqual([1, 1, 1]);
  await expect(scene.getByRole("status")).toHaveText("Cubby waves back!");
});
