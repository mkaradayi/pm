import { expect, type Page } from "@playwright/test";
import { sampleBoard } from "../src/test/board";

export const signIn = async (page: Page, password = "password") => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
};

// Signs in and resets the board to the sample board so tests start from a known state
export const signInToBoard = async (page: Page) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  const response = await page.request.put("/api/board", { data: sampleBoard });
  expect(response.ok()).toBe(true);
  await page.reload();
  await expect(page.getByTestId("card-card-1")).toBeVisible();
};
