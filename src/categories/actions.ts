import { ActionError, defineAction } from "astro:actions";

import type { Database } from "../shared/database";
import { t } from "../shared/i18n";
import { insertCategorizationRule, insertCategory, listCategories } from "./store";
import { categorizationRuleSchema, categorySchema } from "./types";

export function createCategoryActions(db: Database) {
  return {
    list: defineAction({ handler: () => listCategories(db) }),

    create: defineAction({
      input: categorySchema.omit({ id: true }),
      handler: async (input) => {
        const result = await insertCategory(db, input);
        if (!result.ok) {
          throw new ActionError({
            code: "CONFLICT",
            message: t("categories.errors.nameTaken", { name: input.name }),
          });
        }
        return result.value;
      },
    }),

    createRule: defineAction({
      input: categorizationRuleSchema,
      handler: async (input) => {
        const result = await insertCategorizationRule(db, input);
        if (!result.ok) {
          throw new ActionError({
            code: "NOT_FOUND",
            message: t("categories.errors.deleted"),
          });
        }
        return result.value;
      },
    }),
  };
}
