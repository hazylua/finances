import { configDefaults, defineConfig } from "vitest/config";

const integrationTests = "src/**/*.integration.test.ts";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: [...configDefaults.exclude, integrationTests],
        },
      },
      {
        test: {
          name: "integration",
          include: [integrationTests],
          globalSetup: ["./vitest.integration-setup.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
