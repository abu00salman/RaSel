import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  timeout: 60000,
  use: {
    actionTimeout: 7000,
    launchOptions: { executablePath: process.env.CHROMIUM || undefined },
  },
  workers: 1,
});
