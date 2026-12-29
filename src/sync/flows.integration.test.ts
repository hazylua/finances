import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { listAccounts, type ImportedAccount } from "../accounts";
import { insertCategorizationRule, insertCategory } from "../categories";
import { findConnection, type Connection } from "../connections";
import {
  addSampleConnections,
  BANCO_EXEMPLO_CONNECTION,
  createFakeProvider,
  FAKE_PROVIDER_NAME,
  BANCO_MODELO_CONNECTION,
  sampleDataset,
  type FakeConnectionData,
} from "../fake-provider";
import { ok } from "../shared/result";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { categorizeTransaction, listTransactions, type ImportedTransaction } from "../transactions";
import {
  listSyncRuns,
  syncConnection,
  syncDueConnections,
  type BankingProvider,
  type ProviderError,
  type SyncDependencies,
  type TransactionChanges,
} from ".";
import { transactionPayloads } from "./tables";

const db = createTestDatabase();
afterAll(() => db.$client.end());

let modelo: Connection;
let bancoExemplo: Connection;

beforeEach(async () => {
  await resetDatabase(db);
  const connections = await addSampleConnections(db);
  modelo = connectionFor(connections, BANCO_MODELO_CONNECTION);
  bancoExemplo = connectionFor(connections, BANCO_EXEMPLO_CONNECTION);
});

function connectionFor(connections: readonly Connection[], externalId: string): Connection {
  const connection = connections.find((candidate) => candidate.externalId === externalId);
  if (!connection) {
    throw new Error(`No sample connection ${externalId}`);
  }
  return connection;
}

let seconds = 0;
const now = () => new Date(Date.UTC(2026, 11, 3, 12, 0, seconds++));

function dependencies(provider: BankingProvider): SyncDependencies {
  return {
    db,
    provider: async (name) => (name === FAKE_PROVIDER_NAME ? provider : undefined),
    now,
  };
}

function scriptedProvider(
  accounts: ImportedAccount[],
  batches: TransactionChanges[],
): BankingProvider & { cursorsReceived: (string | null)[] } {
  const cursorsReceived: (string | null)[] = [];
  return {
    cursorsReceived,
    fetchAccounts: () => Promise.resolve(ok(accounts)),
    fetchTransactionChanges: ({ cursor }) => {
      cursorsReceived.push(cursor);
      const batch = batches.shift();
      if (!batch) {
        throw new Error("The test ran out of scripted batches");
      }
      return Promise.resolve(ok(batch));
    },
  };
}

function failingProvider(error: ProviderError): BankingProvider {
  return {
    fetchAccounts: () => Promise.resolve({ ok: false, error }),
    fetchTransactionChanges: () => Promise.resolve({ ok: false, error }),
  };
}

const card: ImportedAccount = {
  externalId: "modelo-card",
  name: "Cartão de crédito",
  kind: "credit_card",
  balance: { amount: -6_790n, currency: "BRL" },
};

const pendingPurchase: ImportedTransaction = {
  externalId: "modelo-109",
  accountExternalId: "modelo-card",
  amount: { amount: -6_790n, currency: "BRL" },
  date: "2026-12-02",
  postingDate: null,
  description: "Restaurante Sabor Caseiro",
  counterparty: null,
  status: "pending",
};

function on(externalId: string, accountExternalId: string, date: string): ImportedTransaction {
  return { ...pendingPurchase, externalId, accountExternalId, date };
}

async function transactionsOf(connection: Connection) {
  const accounts = await listAccounts(db, { connectionId: connection.id });
  return listTransactions(db, { accountIds: accounts.map((account) => account.id) });
}

describe("syncConnection", () => {
  test("stores a connection's accounts and transactions on the first run", async () => {
    const result = await syncConnection(dependencies(createFakeProvider(sampleDataset)), modelo.id);

    expect(result).toEqual(
      ok({ accountsUpserted: 2, transactionsUpserted: 13, transactionsRemoved: 0 }),
    );
    const accounts = await listAccounts(db, { connectionId: modelo.id });
    expect(accounts.map((account) => [account.externalId, account.balance.amount])).toEqual([
      ["modelo-card", -6_790n],
      ["modelo-checking", 207_984n],
    ]);
    expect(await transactionsOf(modelo)).toHaveLength(13);
    expect(await transactionsOf(bancoExemplo)).toEqual([]);
  });

  test("records the run with the provider's cursor", async () => {
    await syncConnection(dependencies(createFakeProvider(sampleDataset)), modelo.id);

    const [run] = await listSyncRuns(db, modelo.id);
    expect(run).toMatchObject({
      outcome: "synced",
      cursor: "13",
      detail: null,
      accountsUpserted: 2,
      transactionsUpserted: 13,
      transactionsRemoved: 0,
    });
  });

  test("changes nothing when run again with no new provider data", async () => {
    const deps = dependencies(createFakeProvider(sampleDataset));
    await syncConnection(deps, modelo.id);
    const before = await transactionsOf(modelo);

    const result = await syncConnection(deps, modelo.id);

    expect(result).toEqual(
      ok({ accountsUpserted: 2, transactionsUpserted: 0, transactionsRemoved: 0 }),
    );
    expect(await transactionsOf(modelo)).toEqual(before);
    expect(await listSyncRuns(db, modelo.id)).toHaveLength(2);
  });

  test("picks up transactions the provider reports after the last cursor", async () => {
    const modeloData = sampleDataset.get(BANCO_MODELO_CONNECTION);
    if (!modeloData) throw new Error("setup failed");
    const growing: FakeConnectionData = {
      ...modeloData,
      transactions: [...modeloData.transactions],
    };
    const deps = dependencies(createFakeProvider(new Map([[BANCO_MODELO_CONNECTION, growing]])));
    await syncConnection(deps, modelo.id);

    growing.transactions.push({ ...pendingPurchase, externalId: "modelo-110", date: "2026-12-03" });
    const result = await syncConnection(deps, modelo.id);

    expect(result).toEqual(
      ok({ accountsUpserted: 2, transactionsUpserted: 1, transactionsRemoved: 0 }),
    );
    expect(await transactionsOf(modelo)).toHaveLength(14);
  });

  test("passes the cursor from the last successful run to the provider", async () => {
    const provider = scriptedProvider(
      [card],
      [
        { upserted: [pendingPurchase], removals: { kind: "listed", externalIds: [] }, cursor: "a" },
        { upserted: [], removals: { kind: "listed", externalIds: [] }, cursor: "b" },
      ],
    );
    const deps = dependencies(provider);

    await syncConnection(deps, modelo.id);
    await syncConnection(deps, modelo.id);

    expect(provider.cursorsReceived).toEqual([null, "a"]);
  });

  test("updates a transaction the provider changed and keeps the user's category", async () => {
    const dining = await insertCategory(db, { name: "Dining", kind: "expense" });
    if (!dining.ok) throw new Error("setup failed");
    const posted: ImportedTransaction = {
      ...pendingPurchase,
      amount: { amount: -7_190n, currency: "BRL" },
      postingDate: "2026-12-03",
      status: "posted",
    };
    const deps = dependencies(
      scriptedProvider(
        [card],
        [
          {
            upserted: [pendingPurchase],
            removals: { kind: "listed", externalIds: [] },
            cursor: "1",
          },
          { upserted: [posted], removals: { kind: "listed", externalIds: [] }, cursor: "2" },
        ],
      ),
    );
    await syncConnection(deps, modelo.id);
    const [stored] = await transactionsOf(modelo);
    if (!stored) throw new Error("setup failed");
    await categorizeTransaction(db, { transactionId: stored.id, categoryId: dining.value.id });

    await syncConnection(deps, modelo.id);

    expect(await transactionsOf(modelo)).toEqual([
      {
        ...stored,
        amount: { amount: -7_190n, currency: "BRL" },
        postingDate: "2026-12-03",
        status: "posted",
        categoryId: dining.value.id,
      },
    ]);
  });

  test("deletes transactions the provider removed", async () => {
    const deps = dependencies(
      scriptedProvider(
        [card],
        [
          {
            upserted: [pendingPurchase],
            removals: { kind: "listed", externalIds: [] },
            cursor: "1",
          },
          { upserted: [], removals: { kind: "listed", externalIds: ["modelo-109"] }, cursor: "2" },
        ],
      ),
    );
    await syncConnection(deps, modelo.id);

    const result = await syncConnection(deps, modelo.id);

    expect(result).toEqual(
      ok({ accountsUpserted: 1, transactionsUpserted: 0, transactionsRemoved: 1 }),
    );
    expect(await transactionsOf(modelo)).toEqual([]);
  });

  test("leaves another connection's transaction alone when removing an external id", async () => {
    const shared: ImportedTransaction = {
      ...pendingPurchase,
      accountExternalId: "exemplo-checking",
    };
    const exemploAccount: ImportedAccount = {
      ...card,
      externalId: "exemplo-checking",
      kind: "checking",
    };
    await syncConnection(
      dependencies(
        scriptedProvider(
          [exemploAccount],
          [{ upserted: [shared], removals: { kind: "listed", externalIds: [] }, cursor: "1" }],
        ),
      ),
      bancoExemplo.id,
    );

    await syncConnection(
      dependencies(
        scriptedProvider(
          [card],
          [
            {
              upserted: [],
              removals: { kind: "listed", externalIds: ["modelo-109"] },
              cursor: "1",
            },
          ],
        ),
      ),
      modelo.id,
    );

    expect(await transactionsOf(bancoExemplo)).toHaveLength(1);
  });

  test("categorizes new transactions with the categorization rules", async () => {
    const groceries = await insertCategory(db, { name: "Groceries", kind: "expense" });
    if (!groceries.ok) throw new Error("setup failed");
    await insertCategorizationRule(db, {
      categoryId: groceries.value.id,
      descriptionContains: "supermercado",
    });

    await syncConnection(dependencies(createFakeProvider(sampleDataset)), modelo.id);

    const categorized = (await transactionsOf(modelo)).filter(
      (transaction) => transaction.categoryId !== null,
    );
    expect(
      categorized.map((transaction) => [transaction.externalId, transaction.categoryId]),
    ).toEqual([["modelo-102", groceries.value.id]]);
  });

  test("skips transactions on accounts the provider did not report, and says so", async () => {
    const orphan: ImportedTransaction = { ...pendingPurchase, accountExternalId: "modelo-savings" };
    const deps = dependencies(
      scriptedProvider(
        [card],
        [
          {
            upserted: [pendingPurchase, { ...orphan, externalId: "x" }],
            removals: { kind: "listed", externalIds: [] },
            cursor: "1",
          },
        ],
      ),
    );

    const result = await syncConnection(deps, modelo.id);

    expect(result).toEqual(
      ok({ accountsUpserted: 1, transactionsUpserted: 1, transactionsRemoved: 0 }),
    );
    const [run] = await listSyncRuns(db, modelo.id);
    expect(run?.detail).toBe("Skipped 1 transactions on unreported accounts");
  });

  test("records a rate-limited run without touching data or the cursor", async () => {
    const provider = scriptedProvider(
      [card],
      [{ upserted: [], removals: { kind: "listed", externalIds: [] }, cursor: "after" }],
    );
    await syncConnection(
      dependencies(
        scriptedProvider(
          [card],
          [
            {
              upserted: [pendingPurchase],
              removals: { kind: "listed", externalIds: [] },
              cursor: "before",
            },
          ],
        ),
      ),
      modelo.id,
    );
    const retryAt = new Date("2026-12-03T13:00:00Z");

    const result = await syncConnection(
      dependencies(failingProvider({ kind: "rate_limited", retryAt })),
      modelo.id,
    );
    await syncConnection(dependencies(provider), modelo.id);

    expect(result).toEqual({ ok: false, error: { kind: "rate_limited", retryAt } });
    expect(provider.cursorsReceived).toEqual(["before"]);
    const runs = await listSyncRuns(db, modelo.id);
    expect(runs.map((run) => [run.outcome, run.detail])).toEqual([
      ["synced", null],
      ["rate_limited", "Retry after 2026-12-03T13:00:00.000Z"],
      ["synced", null],
    ]);
    expect((await findConnection(db, modelo.id))?.status).toBe("active");
  });

  test("marks the connection when the provider needs the user to authorize again", async () => {
    const result = await syncConnection(
      dependencies(failingProvider({ kind: "needs_reauthorization" })),
      modelo.id,
    );

    expect(result).toEqual({ ok: false, error: { kind: "needs_reauthorization" } });
    expect((await findConnection(db, modelo.id))?.status).toBe("needs_reauthorization");
    const [run] = await listSyncRuns(db, modelo.id);
    expect(run?.outcome).toBe("needs_reauthorization");
  });

  test("a successful run makes a failing connection active again", async () => {
    await syncConnection(
      dependencies(failingProvider({ kind: "connection_not_found" })),
      modelo.id,
    );
    expect((await findConnection(db, modelo.id))?.status).toBe("failing");

    await syncConnection(dependencies(createFakeProvider(sampleDataset)), modelo.id);

    expect((await findConnection(db, modelo.id))?.status).toBe("active");
  });

  test("records a failed run when no provider is configured for the connection", async () => {
    const deps: SyncDependencies = { db, provider: async () => undefined, now };

    const result = await syncConnection(deps, modelo.id);

    expect(result).toEqual({
      ok: false,
      error: { kind: "provider_not_configured", providerName: FAKE_PROVIDER_NAME },
    });
    const [run] = await listSyncRuns(db, modelo.id);
    expect(run).toMatchObject({
      outcome: "provider_not_configured",
      detail: `No provider named "${FAKE_PROVIDER_NAME}" is configured`,
    });
    expect((await findConnection(db, modelo.id))?.status).toBe("failing");
  });

  test("discards a run whose data is older than a run that already committed", async () => {
    const { promise: olderFetched, resolve: releaseOlder } = Promise.withResolvers<void>();
    const older: BankingProvider = {
      fetchAccounts: () => Promise.resolve(ok([card])),
      fetchTransactionChanges: async () => {
        await olderFetched;
        return ok({
          upserted: [pendingPurchase],
          removals: { kind: "listed", externalIds: [] },
          cursor: "1",
        });
      },
    };
    const newer = scriptedProvider(
      [card],
      [
        {
          upserted: [on("modelo-110", "modelo-card", "2026-12-03")],
          removals: { kind: "listed", externalIds: [] },
          cursor: "2",
        },
      ],
    );

    const olderRun = syncConnection(dependencies(older), modelo.id);
    const newerResult = await syncConnection(dependencies(newer), modelo.id);
    releaseOlder();

    expect(newerResult.ok).toBe(true);
    expect(await olderRun).toEqual({ ok: false, error: { kind: "superseded" } });
    expect((await transactionsOf(modelo)).map((transaction) => transaction.externalId)).toEqual([
      "modelo-110",
    ]);
    const runs = await listSyncRuns(db, modelo.id);
    expect(runs.map((run) => run.cursor)).toEqual(["2"]);
  });

  test("returns unknown_connection for an id that does not exist", async () => {
    const result = await syncConnection(
      dependencies(createFakeProvider(sampleDataset)),
      "00000000-0000-4000-8000-000000000000",
    );

    expect(result).toEqual({ ok: false, error: { kind: "unknown_connection" } });
  });

  describe("with a provider that re-reads a date window", () => {
    const checking: ImportedAccount = { ...card, externalId: "modelo-checking", kind: "checking" };
    const beforeWindow = on("before-window", "modelo-card", "2026-11-01");
    const kept = on("kept", "modelo-card", "2026-12-01");
    const vanished = on("vanished", "modelo-card", "2026-11-20");
    const onChecking = on("on-checking", "modelo-checking", "2026-12-02");

    test("removes stored transactions that are missing from the window", async () => {
      const deps = dependencies(
        scriptedProvider(
          [card, checking],
          [
            {
              upserted: [beforeWindow, kept, vanished, onChecking],
              removals: { kind: "listed", externalIds: [] },
              cursor: "1",
            },
          ],
        ),
      );
      await syncConnection(deps, modelo.id);

      const result = await syncConnection(
        dependencies(
          scriptedProvider(
            [card],
            [
              {
                upserted: [kept, on("new", "modelo-card", "2026-12-03")],
                removals: { kind: "missing_since", from: "2026-11-15" },
                cursor: "2",
              },
            ],
          ),
        ),
        modelo.id,
      );

      expect(result).toEqual(
        ok({ accountsUpserted: 1, transactionsUpserted: 2, transactionsRemoved: 1 }),
      );
      expect((await transactionsOf(modelo)).map((t) => t.externalId).toSorted()).toEqual([
        "before-window",
        "kept",
        "new",
        "on-checking",
      ]);
    });
  });

  test("stores the provider's original records and replaces them on update", async () => {
    const deps = dependencies(
      scriptedProvider(
        [card],
        [
          {
            upserted: [pendingPurchase],
            removals: { kind: "listed", externalIds: [] },
            cursor: "1",
            payloads: new Map([["modelo-109", { status: "PENDING" }]]),
          },
          {
            upserted: [pendingPurchase],
            removals: { kind: "listed", externalIds: [] },
            cursor: "2",
            payloads: new Map([["modelo-109", { status: "POSTED" }]]),
          },
          {
            upserted: [],
            removals: { kind: "listed", externalIds: ["modelo-109"] },
            cursor: "3",
          },
        ],
      ),
    );

    await syncConnection(deps, modelo.id);
    await syncConnection(deps, modelo.id);
    const [stored] = await transactionsOf(modelo);
    expect(
      (await db.select().from(transactionPayloads)).map((row) => [row.transactionId, row.payload]),
    ).toEqual([[stored?.id, { status: "POSTED" }]]);

    await syncConnection(deps, modelo.id);
    expect(await db.select().from(transactionPayloads)).toEqual([]);
  });
});

describe("syncDueConnections", () => {
  test("syncs connections that are due and skips fresh ones", async () => {
    const deps = dependencies(createFakeProvider(sampleDataset));
    await syncConnection(deps, modelo.id);

    const results = await syncDueConnections(deps);

    expect(results).toEqual([
      {
        connectionId: bancoExemplo.id,
        result: ok({ accountsUpserted: 1, transactionsUpserted: 6, transactionsRemoved: 0 }),
      },
    ]);
  });

  test("skips a connection that needs the user to authorize it again", async () => {
    const deps = dependencies(createFakeProvider(sampleDataset));
    await syncConnection(deps, modelo.id);
    await syncConnection(
      dependencies(failingProvider({ kind: "needs_reauthorization" })),
      bancoExemplo.id,
    );
    const runsBefore = await listSyncRuns(db, bancoExemplo.id);

    expect(await syncDueConnections(deps)).toEqual([]);
    expect(await listSyncRuns(db, bancoExemplo.id)).toEqual(runsBefore);
  });
});
