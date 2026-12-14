import type { Page } from "@playwright/test";
import { expect, test } from "./helpers";

test.beforeEach(async ({ username }) => {
  expect(username).toBeTruthy();
});

const visibleCards = (page: Page) => page.locator('[data-testid^="card-"]');

test("searches and filters cards", async ({ page }) => {
  await page.getByLabel("Search cards").fill("layout");
  await expect(visibleCards(page)).toHaveCount(2);
  await expect(page.getByText("2 of 8 cards match")).toBeVisible();

  await page.getByLabel("Search cards").fill("");
  await page.getByLabel("Filter by priority").selectOption("high");
  await expect(visibleCards(page)).toHaveCount(2);
  await page.getByLabel("Filter by label").selectOption("strategy");
  await expect(visibleCards(page)).toHaveCount(1);
  await expect(page.getByTestId("card-card-1")).toBeVisible();

  await page.getByRole("button", { name: /clear filters/i }).click();
  await expect(visibleCards(page)).toHaveCount(8);

  await page.getByRole("button", { name: "Overdue", exact: true }).click();
  await expect(page.getByTestId("card-card-3")).toBeVisible();
  await expect(page.getByTestId("card-card-6")).toBeVisible();
  await expect(visibleCards(page)).toHaveCount(2);
});

test("dragging while filtered keeps hidden cards", async ({ page }) => {
  // Only card-1 matches; both In Progress cards are hidden
  await page.getByLabel("Search cards").fill("roadmap");
  await expect(visibleCards(page)).toHaveCount(1);
  await expect(
    page.getByTestId("column-col-progress").getByText(/no matching cards/i)
  ).toBeVisible();
  const card = page.getByTestId("card-card-1");
  const target = page.getByTestId("column-col-progress");
  const cardBox = (await card.boundingBox())!;
  const targetBox = (await target.boundingBox())!;

  const saved = page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.ok()
  );
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height - 40, {
    steps: 12,
  });
  await page.mouse.up();
  await saved;

  await page.reload();
  const progress = page.getByTestId("column-col-progress");
  await expect(progress.getByTestId("card-card-1")).toBeVisible();
  await expect(progress.locator('[data-testid^="card-"]')).toHaveCount(3);
  await expect(visibleCards(page)).toHaveCount(8);
});
