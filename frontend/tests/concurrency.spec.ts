import { expect, test } from "./helpers";

test("a stale tab reloads instead of overwriting another tab", async ({
  page,
  context,
  username,
}) => {
  expect(username).toBeTruthy();
  // Same user and board in a second tab
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByTestId("card-card-1")).toBeVisible();

  // Tab one renames a column
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.ok());
  await page.getByTestId("column-col-done").getByLabel("Column title").fill("Shipped");
  await saved;

  // Tab two, still on the old version, archives a card: rejected and reloaded
  const rejected = other.waitForResponse((r) => r.request().method() === "PUT");
  await other
    .getByTestId("card-card-1")
    .getByRole("button", { name: "Archive Align roadmap themes", exact: true })
    .click();
  expect((await rejected).status()).toBe(412);
  await expect(other.getByRole("status", { name: "Board reloaded" })).toBeVisible();
  await expect(other.getByTestId("column-col-done").getByLabel("Column title")).toHaveValue(
    "Shipped"
  );
  await expect(other.getByTestId("card-card-1")).toBeVisible();

  // After the reload, tab two saves normally
  const savedAgain = other.waitForResponse((r) => r.request().method() === "PUT" && r.ok());
  await other
    .getByTestId("card-card-1")
    .getByRole("button", { name: "Archive Align roadmap themes", exact: true })
    .click();
  await savedAgain;

  await page.reload();
  await expect(page.getByTestId("column-col-done").getByLabel("Column title")).toHaveValue(
    "Shipped"
  );
  await expect(page.getByTestId("card-card-1")).toHaveCount(0);
  await other.close();
});
