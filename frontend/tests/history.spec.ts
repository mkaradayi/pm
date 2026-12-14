import { expect, test } from "./helpers";

test("restores an earlier version from the history", async ({ page, username }) => {
  expect(username).toBeTruthy();
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.ok());
  await page
    .getByTestId("card-card-3")
    .getByRole("button", { name: "Archive Prototype analytics view", exact: true })
    .click();
  await saved;
  await expect(page.getByTestId("card-card-3")).toHaveCount(0);

  await page.getByRole("button", { name: "History", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "History" });
  const items = dialog.getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("Edited");
  await expect(items.first()).toContainText("Current");

  page.once("dialog", (confirm) => confirm.accept());
  await items.last().getByRole("button", { name: "Restore" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("card-card-3")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("card-card-3")).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("listitem").first()).toContainText(
    "Restored"
  );
});
