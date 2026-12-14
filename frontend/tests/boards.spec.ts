import { boardHeading, expect, PASSWORD, signIn, test } from "./helpers";

const nav = (page: import("@playwright/test").Page) =>
  page.getByRole("navigation", { name: "Boards" });

test("creates, switches, renames and deletes boards", async ({ page, username }) => {
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByLabel("New board name").fill("Launch plan");
  await page.getByLabel("New board name").press("Enter");
  await expect(boardHeading(page, "Launch plan")).toBeVisible();
  await expect(page.getByText(/drop a card here/i)).toHaveCount(5);

  // Add a card on the new board; the first board is unchanged
  const backlog = page.getByTestId("column-col-backlog");
  await backlog.getByRole("button", { name: /add a card/i }).click();
  await backlog.getByPlaceholder("Card title").fill("Launch card");
  const saved = page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.ok()
  );
  await backlog.getByRole("button", { name: /add card/i }).click();
  await saved;

  await nav(page).getByRole("button", { name: "My Board", exact: true }).click();
  await expect(boardHeading(page)).toBeVisible();
  await expect(page.getByText("Launch card")).toHaveCount(0);
  await expect(page.getByTestId("card-card-1")).toBeVisible();

  await nav(page).getByRole("button", { name: "Launch plan", exact: true }).click();
  await expect(page.getByText("Launch card")).toBeVisible();

  // Rename
  await nav(page).getByRole("button", { name: "Rename Launch plan" }).click();
  await page.getByLabel("Board name").fill("Launch v2");
  await page.getByLabel("Board name").press("Enter");
  await expect(boardHeading(page, "Launch v2")).toBeVisible();

  // The selected board and names survive sign out / in
  await page.getByRole("button", { name: /log out/i }).click();
  await signIn(page, username, PASSWORD);
  await expect(boardHeading(page, "Launch v2")).toBeVisible();
  await expect(page.getByText("Launch card")).toBeVisible();

  // Delete
  page.once("dialog", (dialog) => dialog.accept());
  await nav(page).getByRole("button", { name: "Delete Launch v2" }).click();
  await expect(boardHeading(page)).toBeVisible();
  await expect(nav(page).getByRole("button", { name: "Launch v2", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(nav(page).getByRole("listitem")).toHaveCount(1);
});

test("users only see their own boards", async ({ page, browser, username }) => {
  expect(username).toBeTruthy();
  await page.getByRole("button", { name: "New board" }).click();
  await page.getByLabel("New board name").fill("Private board");
  await page.getByLabel("New board name").press("Enter");
  await expect(boardHeading(page, "Private board")).toBeVisible();

  const other = await browser.newPage();
  await signIn(other);
  await expect(nav(other)).toBeVisible();
  await expect(nav(other).getByText("Private board")).toHaveCount(0);
  await other.close();
});
