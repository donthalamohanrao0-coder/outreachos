import { defineConfig } from "@playwright/test";

// Run through e2e/run.sh, which points everything at local Supabase.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 } },
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100/login", reuseExistingServer: false },
});
