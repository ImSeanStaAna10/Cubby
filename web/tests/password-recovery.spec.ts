import { expect, test } from "@playwright/test";
import {
  fixtureEmail,
  fixturePassword,
  mockAuth,
  submitLogin,
} from "./auth-fixture";

test("requests and completes a password reset with a PKCE recovery link", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(
    page.getByRole("heading", { name: "Forgot your password?" }),
  ).toBeVisible();
  const recoveryArt = page.locator(".auth-cottage");
  await expect
    .poll(() =>
      recoveryArt.evaluate((art) => (art as HTMLImageElement).currentSrc),
    )
    .toMatch(/cubby-cottage-night-mobile-/);
  await expect(
    page.getByRole("button", { name: "Send reset link" }),
  ).toBeInViewport();
  await page.getByLabel("Email", { exact: true }).fill(fixtureEmail);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");
  expect(auth.getRecoveryRequest()).toEqual({
    email: fixtureEmail,
    redirect: "http://127.0.0.1:4173/reset-password",
  });

  await page.goto("/reset-password?code=fixture-recovery-code");
  const resetHeading = page.getByRole("heading", {
    name: "Reset your password",
  });
  await expect(resetHeading).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.reload();
  await expect(resetHeading).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(resetHeading).toBeVisible();
  expect(auth.accountHeaders).toEqual([]);

  const password = page.getByLabel("New password", { exact: true });
  const confirmation = page.getByLabel("Confirm new password", { exact: true });
  const save = page.getByRole("button", { name: "Save new password" });
  const newPassword = "a-new-test-only-password";
  await password.fill(newPassword);
  await confirmation.fill("does-not-match");
  await save.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Your passwords must match.",
  );
  expect(auth.getPasswordUpdates()).toBe(0);

  await password.fill(fixturePassword);
  await confirmation.fill(fixturePassword);
  await save.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Choose a different password.",
  );

  await password.fill(newPassword);
  await confirmation.fill(newPassword);
  await save.click();
  await expect(
    page.getByRole("heading", { name: "Password updated" }),
  ).toBeVisible();
  expect(auth.getPasswordUpdates()).toBe(1);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await submitLogin(page, fixturePassword);
  await expect(page.getByRole("alert")).toContainText(
    "Check your email and password",
  );
  await submitLogin(page, newPassword);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
});

test("handles an expired link and lets the visitor retry a rate-limited request", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  await page.goto("/reset-password#error=access_denied&error_code=otp_expired");
  await expect(
    page.getByRole("heading", { name: "Reset link expired" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save new password" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Request a new link" }).click();

  const unknownEmail = "unknown@example.com";
  await page.getByLabel("Email", { exact: true }).fill(unknownEmail);
  auth.setRecoveryStatus(429);
  const sendLink = page.getByRole("button", { name: "Send reset link" });
  await sendLink.click();
  await expect(page.getByRole("alert")).toContainText("Too many attempts");
  auth.setRecoveryStatus(200);
  await sendLink.click();
  await expect(page.getByRole("status")).toContainText("If an account exists");
  expect(auth.getRecoveryRequest().email).toBe(unknownEmail);
});

test("requires a recovery session, even with an ordinary sign-in session", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  await page.goto("/reset-password?code=fixture-recovery-code");
  await expect(
    page.getByRole("heading", { name: "Reset link unavailable" }),
  ).toBeVisible();
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  await page.goto("/reset-password");
  await expect(
    page.getByRole("heading", { name: "Reset link unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save new password" }),
  ).toHaveCount(0);
  expect(auth.getPasswordUpdates()).toBe(0);
});

test("changes the password from Settings after verifying the current password", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  await page.goto("/login");
  await submitLogin(page);
  await expect(
    page.getByRole("heading", { name: "Cabinet room" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Settings" })
    .click();

  const account = page.getByRole("region", { name: "Account" });
  const edit = account.getByRole("button", { name: "Change password" });
  const current = account.getByLabel("Current password", { exact: true });
  await edit.click();
  await expect(current).toBeFocused();
  await account.getByRole("button", { name: "Cancel" }).click();
  await expect(edit).toBeFocused();
  await expect(current).toHaveCount(0);
  await edit.click();

  const password = account.getByLabel("New password", { exact: true });
  const confirm = account.getByLabel("Confirm new password", { exact: true });
  const save = account.getByRole("button", { name: "Save new password" });
  const newPassword = "changed-test-only-password";

  await current.fill("wrong-test-only-password");
  await password.fill(newPassword);
  await confirm.fill("does-not-match");
  await save.click();
  await expect(account.getByRole("alert")).toHaveText(
    "Your passwords must match.",
  );
  await confirm.fill(newPassword);
  await save.click();
  await expect(account.getByRole("alert")).toHaveText(
    "Your current password is incorrect.",
  );
  expect(auth.getPasswordUpdates()).toBe(0);

  await current.fill(fixturePassword);
  await save.click();
  await expect(account.getByRole("status")).toHaveText(
    "Your password was changed.",
  );
  expect(auth.getPasswordUpdates()).toBe(1);
  expect(auth.getRecoveryRequest().email).toBe("");
  await expect(current).toHaveValue("");
  await expect(password).toHaveValue("");
  await expect(confirm).toHaveValue("");
  await page.reload();
  await expect(account.getByText(fixtureEmail, { exact: true })).toBeVisible();

  await account.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await submitLogin(page, fixturePassword);
  await expect(page.getByRole("alert")).toContainText(
    "Check your email and password",
  );
  await submitLogin(page, newPassword);
  await expect(page).toHaveURL(/\/settings$/);
  await expect(account.getByText(fixtureEmail, { exact: true })).toBeVisible();
});
