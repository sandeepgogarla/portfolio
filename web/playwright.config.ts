import { defineConfig, devices } from "@playwright/test";

import { API, API_SECRET, PASSWORD, SITE } from "./e2e/settings";

// The browser tests run against the built site, the real API and a real Postgres. Everything in the
// database is deleted first, so its name has to contain "test".
const env = {
  DATABASE_URL:
    process.env.E2E_DATABASE_URL ?? "postgresql://portfolio:portfolio@127.0.0.1:5432/portfolio_test_site",
  ADMIN_PASSWORD: PASSWORD,
  API_URL: API,
  API_SECRET,
  CRON_SECRET: "c".repeat(40),
  SITE_URL: SITE,
};

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { ...devices["Desktop Chrome"], baseURL: SITE },
  webServer: [
    {
      command: "uv run python -m tests.serve_site",
      cwd: "../api",
      url: `${API}/healthz`,
      env: { ...env, PORT: new URL(API).port },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npx next build && npx next start --port ${new URL(SITE).port}`,
      url: `${SITE}/robots.txt`,
      env,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
