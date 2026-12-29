import { listAccounts, upsertAccounts, type Account, type ImportedAccount } from "../accounts";
import { ensureCategories, listCategorizationRules, type Category } from "../categories";
import { findConnection, listConnections, setConnectionStatus } from "../connections";
import type { Database, DatabaseTransaction } from "../shared/database";
import { err, ok, type Result } from "../shared/result";
import {
  deleteTransactions,
  deleteTransactionsMissingSince,
  upsertTransactions,
  type NewTransaction,
} from "../transactions";
import {
  describeFailure,
  isSyncDue,
  SYNC_INTERVAL_MS,
  toTransactionRows,
  type RecordedSyncError,
} from "./rules";
import {
  findLatestCursor,
  findSyncHistory,
  hasSuccessfulRunStartedAfter,
  insertSyncRun,
  lockConnectionSyncs,
  upsertTransactionPayloads,
} from "./store";
import type {
  BankingProvider,
  ProviderError,
  SyncError,
  SyncSummary,
  TransactionChanges,
  TransactionRemovals,
} from "./types";

export type SyncDependencies = {
  db: Database;
  provider: (name: string) => Promise<BankingProvider | undefined>;
  syncInterval?: (providerName: string) => Promise<number | null>;
  now: () => Date;
};

export async function syncConnection(
  deps: SyncDependencies,
  connectionId: string,
): Promise<Result<SyncSummary, SyncError>> {
  const connection = await findConnection(deps.db, connectionId);
  if (!connection) {
    return err({ kind: "unknown_connection" });
  }

  const startedAt = deps.now();
  const provider = await deps.provider(connection.providerName);
  if (!provider) {
    return recordFailure(deps, {
      connectionId,
      startedAt,
      error: { kind: "provider_not_configured", providerName: connection.providerName },
    });
  }

  const cursor = await findLatestCursor(deps.db, connectionId);
  const fetched = await fetchFromProvider(provider, { externalId: connection.externalId, cursor });
  if (!fetched.ok) {
    return recordFailure(deps, { connectionId, startedAt, error: fetched.error });
  }
  const { accounts: importedAccounts, changes } = fetched.value;

  const rules = await listCategorizationRules(deps.db);
  const summary = await deps.db.transaction(async (tx) => {
    await lockConnectionSyncs(tx, connectionId);
    if (await hasSuccessfulRunStartedAfter(tx, connectionId, startedAt)) {
      return undefined;
    }
    await upsertAccounts(tx, connectionId, importedAccounts);
    const accounts = await listAccounts(tx, { connectionId });
    const categoryIdsByName = await ensureCategories(tx, uniqueByName(changes.categories));
    const { rows, skipped } = toTransactionRows(changes.upserted, {
      accountIdsByExternalId: new Map(accounts.map((account) => [account.externalId, account.id])),
      rules,
      providerCategories: changes.categories,
      categoryIdsByName,
      syncedAt: startedAt,
    });

    const written = await upsertTransactions(tx, rows);
    const { payloads } = changes;
    if (payloads) {
      await upsertTransactionPayloads(
        tx,
        written.flatMap(({ id, externalId }) =>
          payloads.has(externalId)
            ? [{ transactionId: id, payload: payloads.get(externalId), syncedAt: startedAt }]
            : [],
        ),
      );
    }

    const result: SyncSummary = {
      accountsUpserted: importedAccounts.length,
      transactionsUpserted: written.length,
      transactionsRemoved: await applyRemovals(tx, changes.removals, {
        accounts,
        reported: importedAccounts,
        rows,
      }),
    };
    await insertSyncRun(tx, {
      connectionId,
      startedAt,
      finishedAt: deps.now(),
      outcome: "synced",
      detail: skipped > 0 ? `Skipped ${skipped} transactions on unreported accounts` : null,
      cursor: changes.cursor,
      retryAt: null,
      ...result,
    });
    await setConnectionStatus(tx, connectionId, "active");
    return result;
  });
  return summary === undefined ? err({ kind: "superseded" }) : ok(summary);
}

export async function syncDueConnections(
  deps: SyncDependencies,
): Promise<{ connectionId: string; result: Result<SyncSummary, SyncError> }[]> {
  const results: { connectionId: string; result: Result<SyncSummary, SyncError> }[] = [];
  const intervals = new Map<string, number | null>();
  for (const connection of await listConnections(deps.db)) {
    let interval = intervals.get(connection.providerName);
    if (interval === undefined && !intervals.has(connection.providerName)) {
      interval = deps.syncInterval
        ? await deps.syncInterval(connection.providerName)
        : SYNC_INTERVAL_MS;
      intervals.set(connection.providerName, interval);
    }
    if (interval === null || interval === undefined) {
      continue;
    }
    const history = await findSyncHistory(deps.db, connection.id);
    if (isSyncDue(connection, history, deps.now(), interval)) {
      results.push({
        connectionId: connection.id,
        result: await syncConnection(deps, connection.id),
      });
    }
  }
  return results;
}

export async function syncProviderConnections(
  deps: SyncDependencies,
  providerName: string,
): Promise<{ connectionId: string; result: Result<SyncSummary, SyncError> }[]> {
  const results: { connectionId: string; result: Result<SyncSummary, SyncError> }[] = [];
  for (const connection of await listConnections(deps.db)) {
    if (connection.providerName === providerName) {
      results.push({
        connectionId: connection.id,
        result: await syncConnection(deps, connection.id),
      });
    }
  }
  return results;
}

function uniqueByName(categories: TransactionChanges["categories"]): Omit<Category, "id">[] {
  const byName = new Map<string, Omit<Category, "id">>();
  for (const category of categories?.values() ?? []) {
    if (!byName.has(category.name)) {
      byName.set(category.name, category);
    }
  }
  return [...byName.values()];
}

async function applyRemovals(
  tx: DatabaseTransaction,
  removals: TransactionRemovals,
  context: {
    accounts: readonly Account[];
    reported: readonly ImportedAccount[];
    rows: readonly NewTransaction[];
  },
): Promise<number> {
  switch (removals.kind) {
    case "listed":
      return deleteTransactions(tx, {
        accountIds: context.accounts.map((account) => account.id),
        externalIds: removals.externalIds,
      });
    case "missing_since": {
      const reported = new Set(context.reported.map((account) => account.externalId));
      let removed = 0;
      for (const account of context.accounts.filter((a) => reported.has(a.externalId))) {
        removed += await deleteTransactionsMissingSince(tx, {
          accountId: account.id,
          from: removals.from,
          keep: context.rows
            .filter((row) => row.accountId === account.id)
            .map((row) => row.externalId),
        });
      }
      return removed;
    }
  }
}

async function fetchFromProvider(
  provider: BankingProvider,
  connection: { externalId: string; cursor: string | null },
): Promise<Result<{ accounts: ImportedAccount[]; changes: TransactionChanges }, ProviderError>> {
  const accounts = await provider.fetchAccounts(connection.externalId);
  if (!accounts.ok) {
    return accounts;
  }
  const changes = await provider.fetchTransactionChanges({
    connectionExternalId: connection.externalId,
    cursor: connection.cursor,
  });
  if (!changes.ok) {
    return changes;
  }
  return ok({ accounts: accounts.value, changes: changes.value });
}

async function recordFailure(
  deps: SyncDependencies,
  attempt: { connectionId: string; startedAt: Date; error: RecordedSyncError },
): Promise<Result<never, SyncError>> {
  const { outcome, detail, retryAt, connectionStatus } = describeFailure(attempt.error);
  await deps.db.transaction(async (tx) => {
    await insertSyncRun(tx, {
      connectionId: attempt.connectionId,
      startedAt: attempt.startedAt,
      finishedAt: deps.now(),
      outcome,
      detail,
      cursor: null,
      retryAt,
      accountsUpserted: 0,
      transactionsUpserted: 0,
      transactionsRemoved: 0,
    });
    if (connectionStatus) {
      await setConnectionStatus(tx, attempt.connectionId, connectionStatus);
    }
  });
  return err(attempt.error);
}
