import { defineConfig, devices } from "@playwright/test";

// Runs against the Docker container started by scripts/start.*
// Each test signs up its own user (tests/helpers.ts), so tests run in parallel.
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: "http://localhost:8000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
