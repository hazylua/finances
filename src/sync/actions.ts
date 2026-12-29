import { ActionError, defineAction, type ActionErrorCode } from "astro:actions";
import { t } from "../shared/i18n";
import { z } from "../shared/zod";

import { syncConnection, syncProviderConnections, type SyncDependencies } from "./flows";
import { syncErrorCause } from "./labels";
import { listSyncRuns } from "./store";
import type { SyncError } from "./types";

export function createSyncActions(deps: SyncDependencies) {
  return {
    run: defineAction({
      input: z.object({ connectionId: z.uuid() }),
      handler: async ({ connectionId }) => {
        const result = await syncConnection(deps, connectionId);
        if (!result.ok) {
          throw toActionError(result.error);
        }
        return result.value;
      },
    }),

    runProvider: defineAction({
      accept: "form",
      input: z.object({ providerName: z.string().min(1).max(64) }),
      handler: async ({ providerName }) => {
        const results = await syncProviderConnections(deps, providerName);
        const [cause] = results.flatMap(({ result }) =>
          result.ok || result.error.kind === "superseded" ? [] : [syncErrorCause(result.error)],
        );
        return {
          providerName,
          connections: results.length,
          cause,
          transactionsUpserted: results.reduce(
            (total, { result }) => total + (result.ok ? result.value.transactionsUpserted : 0),
            0,
          ),
        };
      },
    }),

    listRuns: defineAction({
      input: z.object({ connectionId: z.uuid() }),
      handler: ({ connectionId }) => listSyncRuns(deps.db, connectionId),
    }),
  };
}

const ERROR_CODES = {
  unknown_connection: "NOT_FOUND",
  superseded: "CONFLICT",
  provider_not_configured: "INTERNAL_SERVER_ERROR",
  rate_limited: "TOO_MANY_REQUESTS",
  needs_reauthorization: "PRECONDITION_FAILED",
  connection_not_found: "BAD_GATEWAY",
  unavailable: "BAD_GATEWAY",
} as const satisfies Record<SyncError["kind"], ActionErrorCode>;

function toActionError(error: SyncError): ActionError {
  return new ActionError({
    code: ERROR_CODES[error.kind],
    message: t("sync.errors.failed", { cause: syncErrorCause(error) }),
  });
}
