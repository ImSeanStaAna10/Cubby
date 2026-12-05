import { expect, test } from "@playwright/test";
import { mockAuth, submitLogin } from "./auth-fixture";

test("shows the public landing and side-mounted account switcher", async ({
  page,
}) => {
  await mockAuth(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const intro = page.getByRole("region", { name: /A private home/ });
  const account = page.getByRole("region", { name: "Sign in to Cubby" });
  await expect(intro).toBeVisible();
  await expect(account).toBeVisible();
  await expect(intro).toContainText("Group things by trip, project, or hobby");
  const header = page.getByRole("banner");
  const footer = page.getByRole("contentinfo");
  const brand = header.getByRole("link", { name: "Cubby home" });
  await expect(brand).toBeVisible();
  await expect(brand.locator("img")).toHaveJSProperty("naturalWidth", 96);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    /cubby-logo.*\.png$/,
  );
  const mascot = page.getByRole("img", { name: "Cubby, a smiling cabinet" });
  await expect(mascot).toBeInViewport();
  await expect(mascot).toHaveJSProperty("naturalWidth", 512);
  const door = page.getByRole("button", { name: /Knock on Cubby/ });
  await door.press("Enter");
  await expect(intro.getByRole("status")).toHaveText("Come on in!");
  await expect(door).toBeFocused();
  await header.getByRole("link", { name: "See a cabinet" }).click();
  await expect(page).toHaveURL(/#cabinet-example$/);
  await expect(
    page.getByRole("region", { name: "Weekend ideas" }),
  ).toBeInViewport();

  await footer.getByRole("link", { name: "Back to top" }).click();
  await expect(page).toHaveURL(/#landing-top$/);
  await expect(header).toBeInViewport();
  await expect(account).toHaveCSS("backdrop-filter", "none");
  const introBounds = await intro.boundingBox();
  const accountBounds = await account.boundingBox();
  expect(accountBounds?.x).toBeGreaterThan(
    (introBounds?.x ?? 0) + (introBounds?.width ?? 0),
  );
  const welcomeBounds = await page.locator(".landing-welcome").boundingBox();
  const extrasBounds = await page.locator(".landing-extras").boundingBox();
  expect(welcomeBounds?.x).toBe(extrasBounds?.x);
  expect(welcomeBounds?.width).toBe(extrasBounds?.width);
  await expect(page).toHaveTitle("Cubby");

  const example = page.getByRole("region", { name: "Weekend ideas" });
  const bookmark = example.getByRole("button", { name: /Cabin guide/ });
  await expect(
    example.getByRole("button", { name: /Trail photos/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(bookmark).toBeVisible();
  await bookmark.press("Enter");
  await expect(bookmark).toHaveAttribute("aria-pressed", "true");
  await expect(example.getByText(/check-in instructions/)).toBeVisible();

  const game = page.getByRole("region", { name: "Sort Cubby’s shelf" });
  const sampleBounds = await page.locator("#cabinet-example").boundingBox();
  const gameBounds = await game.boundingBox();
  expect(gameBounds?.y).toBe(sampleBounds?.y);
  expect(gameBounds?.x).toBeGreaterThan(sampleBounds?.x ?? 0);
  await header.getByRole("link", { name: "Mini game" }).click();
  await expect(page).toHaveURL(/#shelf-game$/);
  await expect(game).toBeFocused();

  const tabs = page.getByRole("navigation", { name: "Account access" });
  await expect(tabs.getByRole("link", { name: "Log in" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await tabs.getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByLabel("Confirm password")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeFocused();
  await expect(tabs.getByRole("link", { name: "Sign up" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await submitLogin(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Cubby home" }).locator("img"),
  ).toHaveJSProperty("naturalWidth", 96);
});

test("keeps the account panel reachable on narrow screens", async ({
  page,
}) => {
  await mockAuth(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Switch to light mode" }),
  ).toBeInViewport({ ratio: 1 });
  const cottage = page.locator(".landing-cottage");
  const selectedArt = () =>
    cottage.evaluate((element) => (element as HTMLImageElement).currentSrc);
  await expect.poll(selectedArt).toMatch(/cubby-cottage-night-mobile-/);
  const knock = page.getByRole("button", { name: /Knock on Cubby/ });
  await knock.press("Enter");
  await expect(page.getByText("Come on in!")).toBeVisible();
  expect(
    await page
      .locator(".landing-porch")
      .evaluate((scene) => scene.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect.poll(selectedArt).toMatch(/cubby-cottage-mobile-/);
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Get started" })
    .click();
  await expect(page).toHaveURL(/#account-access$/);
  await expect(page.getByLabel("Email", { exact: true })).toBeInViewport();
  await expect(
    page.getByRole("region", { name: "Sign in to Cubby" }),
  ).toBeFocused();
  await page
    .getByRole("img", { name: "Cubby, a smiling cabinet" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("img", { name: "Cubby, a smiling cabinet" }),
  ).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );

  await page.goto("/login");
  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in to Cubby" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeInViewport();
  const accountBounds = await page.locator("#account-access").boundingBox();
  const porchBounds = await page.locator(".landing-porch").boundingBox();
  expect(accountBounds?.y).toBeLessThan(porchBounds?.y ?? 0);
});

test("scrolls down to play and restart the shelf game on a phone", async ({
  page,
}) => {
  await mockAuth(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  const game = page.getByRole("region", { name: "Sort Cubby’s shelf" });
  const sampleBounds = await page.locator("#cabinet-example").boundingBox();
  const gameBounds = await game.boundingBox();
  expect(gameBounds?.x).toBe(sampleBounds?.x);
  expect(gameBounds?.y).toBeGreaterThan(sampleBounds?.y ?? 0);
  await expect(game).not.toBeInViewport();
  await game.scrollIntoViewIfNeeded();
  await expect(game).toBeInViewport();
  await expect(
    game.getByText("A link to a cabin guide", { exact: true }),
  ).toBeVisible();

  const photos = game.getByRole("button", { name: "Photos" });
  await photos.click();
  await expect(game.getByRole("status")).toHaveText(/Try another shelf/);
  await expect(game.getByText("0 / 4 sorted")).toBeVisible();

  await game.getByRole("button", { name: "Links" }).press("Enter");
  await expect(game.getByText("1 / 4 sorted")).toBeVisible();
  await photos.click();
  await game.getByRole("button", { name: "Notes" }).press("Enter");
  await photos.click();
  await expect(game.getByText("Shelf sorted!")).toBeVisible();
  await expect(game.getByText("4 / 4 sorted")).toBeVisible();

  const replay = game.getByRole("button", { name: "Play again" });
  await expect(replay).toBeFocused();
  await replay.press("Enter");
  await expect(
    game.getByText("A photo of the garden", { exact: true }),
  ).toBeVisible();
  await expect(game.getByText("0 / 4 sorted")).toBeVisible();
  await expect(photos).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await photos.click();
  await game.getByRole("button", { name: "Notes" }).click();
  await photos.click();
  await game.getByRole("button", { name: "Links" }).click();
  await game.getByRole("link", { name: "Create your own cabinet" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Create your account" }),
  ).toBeFocused();
});
