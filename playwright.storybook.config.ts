import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:6007";

export default defineConfig({
  testDir: "./tests/storybook",
  fullyParallel: true,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, reducedMotion: "reduce", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command:
      "vite preview --config .storybook/vite.config.ts --outDir storybook-static --host 127.0.0.1 --port 6007 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
  },
});
