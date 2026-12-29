import cloudflare from "@astrojs/cloudflare";
import react from "@astrojs/react";
import { defineConfig, envField } from "astro/config";

export default defineConfig({
  site: "https://hazylua.dev",
  base: "/finances",
  output: "server",
  adapter: cloudflare({
    configPath: "tools/cloudflare/wrangler.jsonc",
    imageService: "passthrough",
  }),
  session: false,
  integrations: [react()],
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ],
      styleDirective: {
        resources: ["'self'", { resource: "'unsafe-inline'", kind: "attribute" }],
      },
    },
  },
  env: {
    schema: {
      AUTH_PASSWORD_HASH: envField.string({ context: "server", access: "secret" }),
      SETTINGS_ENCRYPTION_KEY: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
});
