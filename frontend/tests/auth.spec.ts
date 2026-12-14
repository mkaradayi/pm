import { boardHeading, expect, PASSWORD, signIn, test, uniqueUsername } from "./helpers";

test("shows the login form first", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Boards" })).toHaveCount(0);
});

test("rejects wrong credentials", async ({ page }) => {
  await signIn(page, "user", "wrong");
  await expect(
    page.getByRole("alert").filter({ hasText: /invalid username or password/i })
  ).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Boards" })).toHaveCount(0);
});

test("the seed user can sign in", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("navigation", { name: "Boards" })).toContainText("user");
});

test("stays signed in on reload, and logs out", async ({ page, username }) => {
  await page.reload();
  await expect(boardHeading(page)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Boards" })).toContainText(username);

  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("signs up, signs out and signs back in", async ({ page }) => {
  const username = uniqueUsername();
  await page.goto("/");
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /^create account$/i }).click();

  // New accounts start with the sample board
  await expect(boardHeading(page)).toBeVisible();
  await expect(page.getByTestId("card-card-1")).toBeVisible();

  await page.getByRole("button", { name: /log out/i }).click();
  await signIn(page, username, PASSWORD);
  await expect(boardHeading(page)).toBeVisible();

  const deleted = await page.request.post("/api/account/delete", {
    data: { password: PASSWORD },
  });
  expect(deleted.ok()).toBe(true);
});

test("cannot sign up with a taken username", async ({ page, username }) => {
  await page.getByRole("button", { name: /log out/i }).click();
  await page.getByRole("button", { name: /create an account/i }).click();
  await page.getByLabel("Username").fill(username.toUpperCase());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /^create account$/i }).click();
  await expect(page.getByRole("alert").filter({ hasText: /already taken/i })).toBeVisible();
});
