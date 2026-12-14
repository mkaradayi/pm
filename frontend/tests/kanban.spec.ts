import type { Page } from "@playwright/test";
import { sampleBoard } from "../src/test/board";
import { boardHeading, expect, PASSWORD, signIn, test } from "./helpers";

// Every test runs as a fresh user (see the `username` fixture)
test.beforeEach(async ({ username }) => {
  expect(username).toBeTruthy();
});

// Start waiting before the action so a fast save is not missed
const waitForSave = (page: Page) =>
  page.waitForResponse(
    (response) =>
      /\/api\/boards\/\d+$/.test(response.url()) &&
      response.request().method() === "PUT" &&
      response.ok()
  );

test("loads the kanban board", async ({ page }) => {
  await expect(boardHeading(page)).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card and keeps it after reload", async ({ page }) => {
  const firstColumn = page.getByTestId("column-col-backlog");
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  const saved = waitForSave(page);
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();

  await saved;
  await page.reload();
  await expect(page.getByTestId("column-col-backlog").getByText("Playwright card")).toBeVisible();
});

test("renames a column and keeps it after reload", async ({ page }) => {
  const title = page.getByTestId("column-col-backlog").getByLabel("Column title");
  const saved = waitForSave(page);
  await title.fill("Ideas");
  await expect(title).toHaveValue("Ideas");

  await saved;
  await page.reload();
  await expect(
    page.getByTestId("column-col-backlog").getByLabel("Column title")
  ).toHaveValue("Ideas");
});

test("edits a card and keeps it after reload", async ({ page }) => {
  await page
    .getByTestId("card-card-2")
    .getByRole("button", { name: /edit gather customer signals/i })
    .click();
  const dialog = page.getByRole("dialog", { name: "Edit card" });
  await dialog.getByLabel("Title").fill("Edited in e2e");
  await dialog.getByLabel("Details").fill("New details.");
  await dialog.getByLabel("Priority").selectOption("high");
  await dialog.getByLabel("Due date").fill("2999-06-30");
  await dialog.getByLabel("Labels").fill("e2e, web");
  const saved = waitForSave(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);

  await saved;
  await page.reload();
  const card = page.getByTestId("card-card-2");
  await expect(card.getByText("Edited in e2e")).toBeVisible();
  await expect(card.getByText("New details.")).toBeVisible();
  await expect(card.getByText("high")).toBeVisible();
  await expect(card.getByText("Due Jun 30, 2999")).toBeVisible();
  await expect(card.getByText("web")).toBeVisible();
});

test("a new user's board matches the frontend sample board", async ({ page }) => {
  const [board] = await (await page.request.get("/api/boards")).json();
  const data = await (await page.request.get(`/api/boards/${board.id}`)).json();
  expect(data).toEqual(sampleBoard);
});

test("archives, restores and permanently deletes a card", async ({ page }) => {
  const archiveButton = page
    .getByTestId("card-card-3")
    .getByRole("button", { name: "Archive Prototype analytics view", exact: true });
  let saved = waitForSave(page);
  await archiveButton.click();
  await saved;
  await page.reload();
  await expect(page.getByTestId("card-card-1")).toBeVisible();
  await expect(page.getByTestId("card-card-3")).toHaveCount(0);

  // Restore from the archive
  await page.getByRole("button", { name: "Archived (1)" }).click();
  const dialog = page.getByRole("dialog", { name: "Archived cards" });
  await expect(dialog).toContainText("Discovery");
  saved = waitForSave(page);
  await dialog.getByRole("button", { name: "Restore Prototype analytics view" }).click();
  await saved;
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("column-col-discovery").getByTestId("card-card-3")).toBeVisible();

  // Archive again, then delete permanently
  await archiveButton.click();
  await page.getByRole("button", { name: "Archived (1)" }).click();
  page.once("dialog", (confirm) => confirm.accept());
  saved = waitForSave(page);
  await dialog
    .getByRole("button", { name: "Delete Prototype analytics view permanently" })
    .click();
  await saved;
  await expect(dialog).toContainText("No archived cards.");

  await page.reload();
  await expect(page.getByRole("button", { name: "Archived (0)" })).toBeVisible();
  await expect(page.getByTestId("card-card-3")).toHaveCount(0);
});

test("edits a checklist and keeps it after reload", async ({ page }) => {
  const card = page.getByTestId("card-card-5");
  await expect(card.getByTitle("Checklist")).toHaveText("1/2");
  await card.getByRole("button", { name: "Edit Design card layout", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit card" });
  await dialog.getByLabel("Type hierarchy", { exact: true }).check();
  await dialog.getByLabel("New checklist item").fill("Icon set");
  await dialog.getByLabel("New checklist item").press("Enter");
  await expect(dialog).toBeVisible(); // Enter added the item, not saved the card
  const saved = waitForSave(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await saved;

  await page.reload();
  await expect(page.getByTestId("card-card-5").getByTitle("Checklist")).toHaveText("2/3");
});

test("moves a card between columns and keeps it after reload", async ({ page }) => {
  const card = page.getByTestId("card-card-4");
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  const saved = waitForSave(page);
  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-4")).toBeVisible();

  await saved;
  await page.reload();
  await expect(
    page.getByTestId("column-col-review").getByTestId("card-card-4")
  ).toBeVisible();
  await expect(
    page.getByTestId("column-col-progress").getByTestId("card-card-4")
  ).toHaveCount(0);
});

test("shows the same board after logging out and back in", async ({ page, username }) => {
  const title = page.getByTestId("column-col-done").getByLabel("Column title");
  const saved = waitForSave(page);
  await title.fill("Shipped");
  await saved;

  await page.getByRole("button", { name: /log out/i }).click();
  await signIn(page, username, PASSWORD);
  await expect(
    page.getByTestId("column-col-done").getByLabel("Column title")
  ).toHaveValue("Shipped");
});
