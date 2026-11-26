import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./tests",
  workers: process.env.CI ? 1 : undefined,
  use: { baseURL, colorScheme: "light" },
  webServer: {
    command: "node scripts/serve-tests.mjs",
    env: {
      VITE_SUPABASE_URL: "https://cubby-auth.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_fixture",
    },
    url: baseURL,
    reuseExistingServer: false,
  },
});
