import { ActionError, defineAction } from "astro:actions";
import { t } from "../shared/i18n";
import { z } from "../shared/zod";

import { syncIntervalSchema } from "../settings";
import type { Database } from "../shared/database";
import type { SecretBox } from "../shared/secret-box";
import { saveOrganizzeSettings } from "./flows";

const settingsFormSchema = z.object({
  enabled: z.boolean(),
  email: z.email({ error: () => t("organizze.errors.email") }).max(320),
  apiKey: z
    .string()
    .trim()
    .max(512)
    .nullish()
    .transform((key) => (key === "" || key === null ? undefined : key)),
  syncIntervalMinutes: syncIntervalSchema,
});

export function createOrganizzeActions(deps: {
  db: Database;
  secretBox: () => Promise<SecretBox | undefined>;
}) {
  return {
    saveSettings: defineAction({
      accept: "form",
      input: settingsFormSchema,
      handler: async (input) => {
        const result = await saveOrganizzeSettings(
          deps.db,
          await deps.secretBox(),
          input,
          new Date(),
        );
        if (!result.ok) {
          throw new ActionError({
            code: "BAD_REQUEST",
            message:
              result.error === "api_key_required"
                ? t("organizze.errors.apiKeyRequired")
                : t("organizze.errors.cannotSaveKeys"),
          });
        }
        return { saved: true };
      },
    }),
  };
}
