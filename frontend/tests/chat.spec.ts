import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./helpers";

// The container gets the key from the project .env; skip without it
const envPath = join(__dirname, "../../.env");
const hasKey =
  existsSync(envPath) && /^OPENROUTER_API_KEY=\S+/m.test(readFileSync(envPath, "utf8"));

test.skip(!hasKey, "OPENROUTER_API_KEY not set in .env");

test("the AI adds a card through the chat sidebar", async ({ page, username }) => {
  expect(username).toBeTruthy();
  await page.getByRole("button", { name: /ai assistant/i }).click();
  await page.getByLabel("Message").fill('Add a card called "E2E chat card" to Backlog');
  await page.getByRole("button", { name: /send/i }).click();

  const backlog = page.getByTestId("column-col-backlog");
  await expect(backlog.getByText("E2E chat card")).toBeVisible({ timeout: 50_000 });

  await page.reload();
  await expect(page.getByTestId("column-col-backlog").getByText("E2E chat card")).toBeVisible();
});

test("undoes the AI's change", async ({ page, username }) => {
  expect(username).toBeTruthy();
  await page.getByRole("button", { name: /ai assistant/i }).click();
  await page.getByLabel("Message").fill('Add a card called "Undo me" to Backlog');
  await page.getByRole("button", { name: /send/i }).click();

  const backlog = page.getByTestId("column-col-backlog");
  await expect(backlog.getByText("Undo me")).toBeVisible({ timeout: 50_000 });
  await page.getByRole("button", { name: /undo ai change/i }).click();
  await expect(backlog.getByText("Undo me")).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId("card-card-1")).toBeVisible();
  await expect(page.getByText("Undo me")).toHaveCount(0);
});
