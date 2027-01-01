import { defineConfig, devices } from "@playwright/test";
import { PREVIEW_KEY } from "./tests/support/preview-key";

// Both servers serve the production build made beforehand (`npm run test:e2e`
// builds first; CI builds in its own step). One runs with the store open, for
// the store's own tests; the other with the launch gate closed, as deployed,
// for the "gate" project. In CI, a server already on a port is never reused.
const ci = Boolean(process.env.CI);
const port = Number(process.env.PLAYWRIGHT_PORT ?? 3000);
const baseURL = `http://localhost:${port}`;
const gatePort = port + 1;
const gateURL = `http://localhost:${gatePort}`;

const GATE_TESTS = "**/coming-soon.spec.ts";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: ci,
  reporter: ci ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: ci ? "retain-on-failure" : "off",
  },
  webServer: [
    {
      command: `npx next start -p ${port}`,
      url: baseURL,
      env: { STOREFRONT: "open" },
      reuseExistingServer: !ci,
      timeout: 60_000,
    },
    {
      command: `npx next start -p ${gatePort}`,
      url: gateURL,
      // Placeholders, not credentials: enough for the live COD configuration
      // to resolve. The gate tests never send an order that would use them.
      env: {
        STOREFRONT: "",
        STORE_PREVIEW_SECRET: PREVIEW_KEY,
        CHECKOUT_MODE: "live",
        OWNER_ORDERS: "real",
        SUPABASE_URL: "https://brrydhnpwkfejehksdkn.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "e2e-placeholder",
        COD_SHEET_APPS_SCRIPT_URL: "https://script.google.com/macros/s/e2e-placeholder-not-a-deployment/exec",
        COD_SHEET_SIGNING_SECRET: "e2e-placeholder-signing-secret-0000",
      },
      reuseExistingServer: !ci,
      timeout: 60_000,
    },
  ],
  projects: [
    {
      name: "mobile",
      testIgnore: GATE_TESTS,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "desktop",
      testIgnore: GATE_TESTS,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "gate",
      testMatch: GATE_TESTS,
      use: { ...devices["Desktop Chrome"], baseURL: gateURL },
    },
  ],
});
