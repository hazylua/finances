import { defineConfig, devices } from "@playwright/test";

import { E2E_DATABASE_URL } from "./e2e/database";
import { E2E_PASSWORD_HASH, E2E_SETTINGS_ENCRYPTION_KEY } from "./e2e/secrets";
import { SIGNED_IN_STATE } from "./e2e/signed-in";

const port = 4321;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env["CI"]),
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${port}`,
    storageState: SIGNED_IN_STATE,
  },
  webServer: {
    command: [
      "pnpm build &&",
      `wrangler dev -c dist/server/wrangler.json --ip localhost --port ${port}`,
      `--var "AUTH_PASSWORD_HASH:${E2E_PASSWORD_HASH}"`,
      `--var "SETTINGS_ENCRYPTION_KEY:${E2E_SETTINGS_ENCRYPTION_KEY}"`,
    ].join(" "),
    url: `http://localhost:${port}/finances/login`,
    env: {
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: E2E_DATABASE_URL,
    },
    reuseExistingServer: false,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "fresh database", testMatch: /fresh-database\.setup\.ts/, dependencies: ["chromium"] },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      dependencies: ["fresh database"],
    },
  ],
});
