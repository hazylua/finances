import { suggestCategory, type CategorizationRule } from "../categories";
import type { ConnectionStatus } from "../connections";
import { dedupeByExternalId, type ImportedTransaction, type NewTransaction } from "../transactions";
import type { SyncError, SyncOutcome, SyncRun } from "./types";

export function toTransactionRows(
  imported: readonly ImportedTransaction[],
  context: {
    accountIdsByExternalId: ReadonlyMap<string, string>;
    rules: readonly CategorizationRule[];
    providerCategories?: ReadonlyMap<string, { name: string }> | undefined;
    categoryIdsByName?: ReadonlyMap<string, string>;
    syncedAt: Date;
  },
): { rows: NewTransaction[]; skipped: number } {
  const rows: NewTransaction[] = [];
  let skipped = 0;
  for (const { accountExternalId, transfer, ...transaction } of dedupeByExternalId(imported)) {
    const accountId = context.accountIdsByExternalId.get(accountExternalId);
    if (accountId === undefined) {
      skipped += 1;
      continue;
    }
    const category = context.providerCategories?.get(transaction.externalId);
    rows.push({
      ...transaction,
      accountId,
      categoryId:
        suggestCategory(transaction.description, context.rules) ??
        (category ? (context.categoryIdsByName?.get(category.name) ?? null) : null),
      providerTransfer: transfer ?? false,
      syncedAt: context.syncedAt,
    });
  }
  return { rows, skipped };
}

export type RecordedSyncError = Exclude<SyncError, { kind: "unknown_connection" | "superseded" }>;

export function describeFailure(error: RecordedSyncError): {
  outcome: SyncOutcome;
  detail: string | null;
  retryAt: Date | null;
  connectionStatus: ConnectionStatus | undefined;
} {
  switch (error.kind) {
    case "rate_limited":
      return {
        outcome: "rate_limited",
        detail: `Retry after ${error.retryAt.toISOString()}`,
        retryAt: error.retryAt,
        connectionStatus: undefined,
      };
    case "unavailable":
      return {
        outcome: "unavailable",
        detail: error.detail,
        retryAt: null,
        connectionStatus: undefined,
      };
    case "needs_reauthorization":
      return {
        outcome: "needs_reauthorization",
        detail: null,
        retryAt: null,
        connectionStatus: "needs_reauthorization",
      };
    case "connection_not_found":
      return {
        outcome: "connection_not_found",
        detail: null,
        retryAt: null,
        connectionStatus: "failing",
      };
    case "provider_not_configured":
      return {
        outcome: "provider_not_configured",
        detail: `No provider named "${error.providerName}" is configured`,
        retryAt: null,
        connectionStatus: "failing",
      };
  }
}

export const SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;

export const FAILURE_BACKOFF_MS = 30 * 60 * 1000;

export function isSyncDue(
  connection: { status: ConnectionStatus },
  history: { latest: SyncRun | undefined; latestSuccess: SyncRun | undefined },
  now: Date,
  intervalMs: number = SYNC_INTERVAL_MS,
): boolean {
  if (connection.status === "needs_reauthorization") {
    return false;
  }
  const { latest, latestSuccess } = history;
  if (latest && latest.outcome !== "synced") {
    const retryAt = latest.retryAt ?? new Date(latest.finishedAt.getTime() + FAILURE_BACKOFF_MS);
    if (now < retryAt) {
      return false;
    }
  }
  if (latestSuccess && now.getTime() - latestSuccess.finishedAt.getTime() < intervalMs) {
    return false;
  }
  return true;
}
