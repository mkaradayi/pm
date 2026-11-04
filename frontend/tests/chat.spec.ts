import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { signInToBoard } from "./helpers";

// The container gets the key from the project .env; skip without it
const envPath = join(__dirname, "../../.env");
const hasKey =
  existsSync(envPath) && /^OPENROUTER_API_KEY=\S+/m.test(readFileSync(envPath, "utf8"));

test.skip(!hasKey, "OPENROUTER_API_KEY not set in .env");

test("the AI adds a card through the chat sidebar", async ({ page }) => {
  await signInToBoard(page);
  await page.getByRole("button", { name: /ai assistant/i }).click();
  await page.getByLabel("Message").fill('Add a card called "E2E chat card" to Backlog');
  await page.getByRole("button", { name: /send/i }).click();

  const backlog = page.getByTestId("column-col-backlog");
  await expect(backlog.getByText("E2E chat card")).toBeVisible({ timeout: 50_000 });

  await page.reload();
  await expect(page.getByTestId("column-col-backlog").getByText("E2E chat card")).toBeVisible();
});
