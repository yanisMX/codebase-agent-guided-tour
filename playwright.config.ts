import { defineConfig } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}` },
  // Production build: the CSP differs in development (unsafe-eval), so test what ships.
  webServer: {
    // Fixture GitHub and in-memory store (T9: refused at start-up when VERCEL_ENV=production).
    env: { GUIDED_TOUR_FAKES: "1" },
    command: `npm run build && npm run start -- -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
