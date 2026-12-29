import { ActionError, defineAction } from "astro:actions";

import type { Database } from "../shared/database";
import { t } from "../shared/i18n";
import { correctTransfer } from "./flows";
import type { CorrectionError } from "./rules";
import { transferCorrectionSchema } from "./types";

export function createTransferActions(db: Database) {
  return {
    correct: defineAction({
      input: transferCorrectionSchema,
      handler: async (correction) => {
        const result = await correctTransfer(db, correction);
        if (!result.ok) {
          throw toActionError(result.error);
        }
      },
    }),
  };
}

function toActionError(error: CorrectionError): ActionError {
  switch (error.kind) {
    case "transaction_not_found":
      return new ActionError({
        code: "NOT_FOUND",
        message: t("transfers.errors.transactionNotFound", { id: error.transactionId }),
      });
    case "not_an_outflow_and_inflow":
      return new ActionError({
        code: "BAD_REQUEST",
        message: t("transfers.errors.notAPair"),
      });
    case "already_paired":
      return new ActionError({
        code: "CONFLICT",
        message: t("transfers.errors.alreadyPaired", { id: error.transactionId }),
      });
  }
}
