import { expect, PASSWORD, signIn, test } from "./helpers";

test("changes the password", async ({ page, username }) => {
  await page.getByRole("button", { name: /account/i }).click();
  const dialog = page.getByRole("dialog", { name: "Account" });
  await dialog.getByLabel("Current password").fill(PASSWORD);
  await dialog.getByLabel("New password").fill("changed-password");
  await dialog.getByRole("button", { name: /change password/i }).click();
  await expect(dialog.getByRole("status")).toHaveText("Password changed.");
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: /log out/i }).click();
  await signIn(page, username, PASSWORD);
  await expect(page.getByRole("alert").filter({ hasText: /invalid/i })).toBeVisible();
  await signIn(page, username, "changed-password");
  await expect(page.getByRole("navigation", { name: "Boards" })).toBeVisible();

  // Restore so the fixture can delete the account
  const restored = await page.request.post("/api/account/password", {
    data: { currentPassword: "changed-password", newPassword: PASSWORD },
  });
  expect(restored.ok()).toBe(true);
});

test("deletes the account", async ({ page, username }) => {
  await page.getByRole("button", { name: /account/i }).click();
  const dialog = page.getByRole("dialog", { name: "Account" });
  await dialog.getByLabel("Password to confirm").fill(PASSWORD);
  await dialog.getByRole("button", { name: /delete account/i }).click();

  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(page, username, PASSWORD);
  await expect(page.getByRole("alert").filter({ hasText: /invalid/i })).toBeVisible();
});
