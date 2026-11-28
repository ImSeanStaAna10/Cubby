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
  await header.getByRole("link", { name: "See a cabinet" }).click();
  await expect(page).toHaveURL(/#cabinet-example$/);
  await expect(
    page.getByRole("region", { name: "Weekend ideas" }),
  ).toBeInViewport();

  const mascot = page.getByRole("img", { name: "Cubby, a smiling cabinet" });
  await expect(mascot).toBeInViewport();
  await expect(mascot).toHaveJSProperty("naturalWidth", 512);

  await footer.getByRole("link", { name: "Back to top" }).click();
  await expect(page).toHaveURL(/#landing-top$/);
  await expect(header).toBeInViewport();
  await expect(account).toHaveCSS("backdrop-filter", "none");
  const introBounds = await intro.boundingBox();
  const accountBounds = await account.boundingBox();
  expect(accountBounds?.x).toBeGreaterThan(
    (introBounds?.x ?? 0) + (introBounds?.width ?? 0),
  );
  await expect(page).toHaveTitle("Cubby");

  const example = page.getByRole("region", { name: "Weekend ideas" });
  const bookmark = example.getByRole("button", { name: /Cabin guide/ });
  await bookmark.press("Enter");
  await expect(bookmark).toHaveAttribute("aria-pressed", "true");
  await expect(example.getByText(/check-in instructions/)).toBeVisible();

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
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Switch to light mode" }),
  ).toBeInViewport({ ratio: 1 });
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
});
