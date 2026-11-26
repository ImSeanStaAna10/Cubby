import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { mockAuth, submitLogin } from "./auth-fixture";

const portraitBytes = readFileSync(
  new URL("../src/assets/cubby-cabinet.webp", import.meta.url),
);
const portrait = {
  name: "portrait.webp",
  mimeType: "image/webp",
  buffer: portraitBytes,
};

async function mockProfile(page: Page) {
  const auth = await mockAuth(page);
  let displayName: string | null = null;
  let avatarUrl: string | null = null;
  let uploads = 0;
  let failingRead = false;
  let failingUpload = false;

  await page.route("https://cubby-avatar.test/**", (route) =>
    route.fulfill({ contentType: "image/webp", body: portraitBytes }),
  );

  await page.route("**/api/profile", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer " + auth.jwt);
    if (request.method() === "PATCH") {
      displayName = request.postDataJSON().displayName;
      return route.fulfill({ json: { displayName } });
    }
    if (failingRead) return route.fulfill({ status: 503 });
    return route.fulfill({ json: { displayName, avatarUrl } });
  });

  await page.route("**/api/profile/avatar", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer " + auth.jwt);
    if (request.method() === "DELETE") {
      avatarUrl = null;
      return route.fulfill({ status: 204 });
    }
    expect(request.method()).toBe("PUT");
    expect(request.headers()["content-type"]).toMatch(
      /^multipart\/form-data; boundary=/,
    );
    expect(request.postData()).toContain('name="avatar"');
    if (failingUpload) return route.fulfill({ status: 503 });
    uploads += 1;
    avatarUrl = "https://cubby-avatar.test/portrait-" + uploads + ".webp";
    return route.fulfill({ json: { avatarUrl } });
  });

  return {
    failRead: (value: boolean) => {
      failingRead = value;
    },
    failUpload: (value: boolean) => {
      failingUpload = value;
    },
  };
}

test("edits the profile and uses the saved picture as the Dashboard friend's head", async ({
  page,
}) => {
  const profile = await mockProfile(page);
  await page.goto("/login");
  await submitLogin(page);

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const friend = page.getByRole("img", {
    name: "Your profile as Cubby's friend",
  });
  await expect(friend.locator(".profile-avatar")).toHaveText("CT");
  await nav.getByRole("link", { name: "Settings" }).click();

  const settings = page.getByRole("region", { name: "Profile" });
  const name = settings.getByRole("textbox", { name: "Display name" });
  const saveName = settings.getByRole("button", { name: "Save name" });
  await name.fill("x".repeat(51));
  await saveName.click();
  await expect(settings.getByRole("alert")).toHaveText(
    "Use 50 characters or fewer.",
  );
  await name.fill("Sean");
  await saveName.click();
  await expect(settings.getByRole("status")).toHaveText("Name saved.");

  const picker = settings.getByLabel("Choose profile picture");
  await picker.setInputFiles(portrait);
  const preview = settings
    .getByRole("img", { name: "Photo preview" })
    .locator("img");
  await expect(preview).toHaveAttribute("src", /^blob:/);
  await settings.getByRole("button", { name: "Save photo" }).click();
  await expect(
    settings.getByRole("status").filter({ hasText: "Photo saved." }),
  ).toBeVisible();

  await nav.getByRole("link", { name: "Dashboard" }).click();
  await expect(
    page.getByText("Hi, Sean! Welcome back to Cubby."),
  ).toBeVisible();
  await expect(friend.locator("img")).toHaveAttribute(
    "src",
    /portrait-1\.webp$/,
  );
  await expect(friend.locator("img")).toHaveJSProperty("complete", true);
  await page.reload();
  await expect(friend.locator("img")).toHaveAttribute(
    "src",
    /portrait-1\.webp$/,
  );

  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(name).toHaveValue("Sean");
  await picker.setInputFiles({ ...portrait, name: "replacement.webp" });
  profile.failUpload(true);
  await settings.getByRole("button", { name: "Save photo" }).click();
  await expect(settings.getByRole("alert")).toHaveText(
    "Photo could not be updated. Try again.",
  );
  await settings.getByRole("button", { name: "Cancel preview" }).click();
  await expect(
    settings
      .getByRole("img", { name: "Current profile picture" })
      .locator("img"),
  ).toHaveAttribute("src", /portrait-1\.webp$/);

  profile.failUpload(false);
  await picker.setInputFiles({ ...portrait, name: "replacement.webp" });
  await settings.getByRole("button", { name: "Save photo" }).click();
  await expect(
    settings
      .getByRole("img", { name: "Current profile picture" })
      .locator("img"),
  ).toHaveAttribute("src", /portrait-2\.webp$/);
  await settings.getByRole("button", { name: "Remove photo" }).click();
  await expect(
    settings.getByRole("status").filter({ hasText: "Photo removed." }),
  ).toBeVisible();
  await name.fill("");
  await saveName.click();
  await expect(name).toHaveValue("");
  await expect(saveName).toBeDisabled();

  await nav.getByRole("link", { name: "Dashboard" }).click();
  await expect(friend.locator(".profile-avatar")).toHaveText("CT");
  await expect(friend.locator("img")).toHaveCount(0);
  await nav.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(friend).toHaveCount(0);
  await expect(page).toHaveURL(/\/login$/);
});

test("recovers from profile load errors and rejects invalid uploads on narrow screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.emulateMedia({ colorScheme: "dark" });
  const profile = await mockProfile(page);
  profile.failRead(true);
  await page.goto("/settings");
  await submitLogin(page);

  const settings = page.getByRole("region", { name: "Profile" });
  await expect(settings.getByRole("alert")).toHaveText(
    "Cubby couldn't load your profile.",
  );
  profile.failRead(false);
  await settings.getByRole("button", { name: "Retry profile" }).click();
  const picker = settings.getByLabel("Choose profile picture");
  await expect(picker).toBeAttached();

  await picker.setInputFiles({
    name: "invalid.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Invalid avatar fixture."),
  });
  await expect(settings.getByRole("alert")).toHaveText(
    "Choose a JPEG, PNG, or WebP image.",
  );
  await picker.setInputFiles({
    ...portrait,
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await expect(settings.getByRole("alert")).toHaveText(
    "Choose an image that is 5 MiB or smaller.",
  );
  await expect(
    settings.getByRole("button", { name: "Save photo" }),
  ).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
