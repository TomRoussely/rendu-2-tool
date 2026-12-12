import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 90000,
  expect: { timeout: 20000 },
  workers: 1,
  use: {
    // Next allows one dev server per project: SOUNDPRINT_URL targets a running one.
    baseURL: process.env.SOUNDPRINT_URL ?? "http://127.0.0.1:3100",
    viewport: { width: 1440, height: 1050 },
  },
  webServer: process.env.SOUNDPRINT_URL ? undefined : {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: true,
    timeout: 120000,
  },
});
