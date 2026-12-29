import type { ImportedAccount } from "../accounts";
import type { Category } from "../categories";
import type { LocalDate } from "../shared/dates";
import type { Result } from "../shared/result";
import type { ImportedTransaction } from "../transactions";

export type ProviderError =
  | { kind: "rate_limited"; retryAt: Date }
  | { kind: "needs_reauthorization" }
  | { kind: "connection_not_found" }
  | { kind: "unavailable"; detail: string };

export type TransactionRemovals =
  | { kind: "listed"; externalIds: string[] }
  | { kind: "missing_since"; from: LocalDate };

export type TransactionChanges = {
  upserted: ImportedTransaction[];
  removals: TransactionRemovals;
  cursor: string;
  payloads?: ReadonlyMap<string, unknown>;
  categories?: ReadonlyMap<string, Omit<Category, "id">>;
};

export type BankingProvider = {
  fetchAccounts: (
    connectionExternalId: string,
  ) => Promise<Result<ImportedAccount[], ProviderError>>;
  fetchTransactionChanges: (request: {
    connectionExternalId: string;
    cursor: string | null;
  }) => Promise<Result<TransactionChanges, ProviderError>>;
};

export const SYNC_OUTCOMES = [
  "synced",
  "rate_limited",
  "needs_reauthorization",
  "connection_not_found",
  "unavailable",
  "provider_not_configured",
] as const;

export type SyncOutcome = (typeof SYNC_OUTCOMES)[number];

export type SyncSummary = {
  accountsUpserted: number;
  transactionsUpserted: number;
  transactionsRemoved: number;
};

export type SyncError =
  | { kind: "unknown_connection" }
  | { kind: "superseded" }
  | { kind: "provider_not_configured"; providerName: string }
  | ProviderError;

export type SyncRun = SyncSummary & {
  id: string;
  connectionId: string;
  startedAt: Date;
  finishedAt: Date;
  outcome: SyncOutcome;
  detail: string | null;
  cursor: string | null;
  retryAt: Date | null;
};
