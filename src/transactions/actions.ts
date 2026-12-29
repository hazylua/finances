import { ActionError, defineAction } from "astro:actions";
import { t } from "../shared/i18n";
import { z } from "../shared/zod";

import { localDateSchema } from "../shared/dates";
import type { Database } from "../shared/database";
import {
  categorizeTransaction,
  markAsRefund,
  type CategorizeError,
  type RefundError,
} from "./flows";
import { listTransactions } from "./store";

export function createTransactionActions(db: Database) {
  return {
    list: defineAction({
      input: z.object({
        accountIds: z.array(z.uuid()).optional(),
        from: localDateSchema.optional(),
        to: localDateSchema.optional(),
      }),
      handler: (filter) => listTransactions(db, filter),
    }),

    categorize: defineAction({
      input: z.object({ transactionId: z.uuid(), categoryId: z.uuid().nullable() }),
      handler: async (input) => {
        const result = await categorizeTransaction(db, input);
        if (!result.ok) {
          throw toActionError(result.error);
        }
      },
    }),

    markAsRefund: defineAction({
      input: z.object({ transactionId: z.uuid() }),
      handler: async ({ transactionId }) => {
        const result = await markAsRefund(db, transactionId);
        if (!result.ok) {
          throw toRefundError(result.error);
        }
        return result.value;
      },
    }),
  };
}

function toRefundError(error: RefundError): ActionError {
  switch (error.kind) {
    case "transaction_not_found":
      return new ActionError({
        code: "NOT_FOUND",
        message: t("transactions.errors.removed"),
      });
    case "not_money_in":
      return new ActionError({ code: "BAD_REQUEST", message: t("transactions.errors.notMoneyIn") });
    case "no_purchase_found":
      return new ActionError({
        code: "NOT_FOUND",
        message: t("transactions.errors.noPurchase"),
      });
  }
}

function toActionError(error: CategorizeError): ActionError {
  switch (error.kind) {
    case "transaction_not_found":
      return new ActionError({
        code: "NOT_FOUND",
        message: t("transactions.errors.removed"),
      });
    case "category_not_found":
      return new ActionError({
        code: "NOT_FOUND",
        message: t("categories.errors.deleted"),
      });
  }
}
