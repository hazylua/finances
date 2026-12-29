import { existsSync } from "node:fs";

import { defineConfig } from "drizzle-kit";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const url = process.env["DATABASE_URL"];

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/*/tables.ts",
  out: "./drizzle",
  strict: true,
  ...(url ? { dbCredentials: { url } } : {}),
});
