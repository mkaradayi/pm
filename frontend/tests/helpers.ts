import { expect, test as base, type Page } from "@playwright/test";

export const PASSWORD = "e2e-password";

export const uniqueUsername = () =>
  `e2e-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const signIn = async (page: Page, username = "user", password = "password") => {
  await page.goto("/");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
};

export const boardHeading = (page: Page, name = "My Board") =>
  page.getByRole("heading", { name, level: 1 });

// `username`: a fresh account, signed in on `page` with its seeded "My Board" open.
// The account is deleted after the test, so tests never share data.
export const test = base.extend<{ username: string }>({
  username: async ({ page }, provide) => {
    const username = uniqueUsername();
    const response = await page.request.post("/api/register", {
      data: { username, password: PASSWORD },
    });
    expect(response.ok()).toBe(true);
    await page.goto("/");
    await expect(page.getByTestId("card-card-1")).toBeVisible();

    await provide(username);

    // The test may have signed out, so sign in again before deleting
    await page.request.post("/api/login", { data: { username, password: PASSWORD } });
    await page.request.post("/api/account/delete", { data: { password: PASSWORD } });
  },
});

export { expect };
