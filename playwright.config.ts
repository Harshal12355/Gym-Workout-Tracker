import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  // Chromium launch on this Mac sometimes stalls ~40 s; the budget covers that without retries hiding app failures.
  timeout: 120000,
  expect: { timeout: 10000 },
  use: { baseURL: "http://127.0.0.1:5173", trace: "retain-on-failure" },
  projects: [{ name: "pixel", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npm run build && npx vite preview --host 127.0.0.1 --port 5173",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: !process.env.CI,
  },
});
