import { ActionError, defineAction } from "astro:actions";
import { t } from "../shared/i18n";
import { z } from "../shared/zod";

import type { Database } from "../shared/database";
import { transactionFilterSchema, transactionPageRequestSchema } from "../transactions";
import {
  buildCashFlowReport,
  buildCustomReport,
  buildMonthlyCashFlow,
  listTransactionPage,
  saveReport,
} from "./flows";
import { deleteSavedReport, listSavedReports } from "./store";
import { customReportSpecSchema, saveReportInputSchema } from "./types";

export function createReportActions(db: Database) {
  return {
    transactions: defineAction({
      input: transactionPageRequestSchema,
      handler: (request) => listTransactionPage(db, request),
    }),
    monthlyCashFlow: defineAction({
      input: transactionFilterSchema,
      handler: (filter) => buildMonthlyCashFlow(db, filter),
    }),
    cashFlow: defineAction({
      input: transactionFilterSchema,
      handler: (filter) => buildCashFlowReport(db, filter),
    }),
    custom: defineAction({
      input: customReportSpecSchema,
      handler: (spec) => buildCustomReport(db, spec),
    }),
    listSaved: defineAction({ handler: () => listSavedReports(db) }),
    save: defineAction({
      input: saveReportInputSchema,
      handler: async (input) => {
        const result = await saveReport(db, input);
        if (!result.ok) {
          throw new ActionError({
            code: "CONFLICT",
            message: t("reports.errors.nameTaken", { name: input.name }),
          });
        }
        return result.value;
      },
    }),
    deleteSaved: defineAction({
      input: z.object({ id: z.uuid() }),
      handler: async ({ id }) => {
        await deleteSavedReport(db, id);
      },
    }),
  };
}
