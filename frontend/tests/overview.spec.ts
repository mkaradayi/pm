import { boardHeading, expect, test } from "./helpers";

const nav = (page: import("@playwright/test").Page) =>
  page.getByRole("navigation", { name: "Boards" });

test("shows all boards and due cards, and opens boards", async ({ page, username }) => {
  expect(username).toBeTruthy();
  // A second board with a card due today
  const created = await (
    await page.request.post("/api/boards", { data: { name: "Launch" } })
  ).json();
  const url = `/api/boards/${created.id}`;
  const board = await (await page.request.get(url)).json();
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  board.cards.ship = {
    id: "ship",
    title: "Ship it",
    details: "",
    priority: "high",
    dueDate: today,
    labels: [],
  };
  board.columns[2].cardIds.push("ship");
  expect((await page.request.put(url, { data: board })).ok()).toBe(true);

  await page.reload();
  await nav(page).getByRole("button", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();

  await expect(page.getByRole("button", { name: "Open My Board" })).toContainText("25% done");
  await expect(page.getByRole("button", { name: "Open Launch" })).toContainText("1 card");

  const overdue = page.getByRole("region", { name: "Overdue" });
  await expect(overdue.getByRole("button")).toHaveCount(2);
  const soon = page.getByRole("region", { name: /due in the next 7 days/i });
  await expect(soon.getByRole("button")).toHaveCount(1);
  await expect(soon).toContainText("Launch / In Progress");

  // The overview stays selected across reloads
  await page.reload();
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();

  await soon.getByRole("button").click();
  await expect(boardHeading(page, "Launch")).toBeVisible();
  await expect(page.getByTestId("card-ship")).toBeVisible();
});
