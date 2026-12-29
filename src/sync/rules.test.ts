import { describe, expect, test } from "vitest";

import type { ImportedTransaction } from "../transactions";
import {
  describeFailure,
  FAILURE_BACKOFF_MS,
  isSyncDue,
  SYNC_INTERVAL_MS,
  toTransactionRows,
} from "./rules";
import type { SyncRun } from "./types";

const groceries = "11111111-1111-4111-8111-111111111111";
const syncedAt = new Date("2026-12-03T12:00:00Z");

function imported(
  externalId: string,
  accountExternalId: string,
  description = "",
): ImportedTransaction {
  return {
    externalId,
    accountExternalId,
    amount: { amount: -1_000n, currency: "BRL" },
    date: "2026-12-01",
    postingDate: null,
    description,
    counterparty: null,
    status: "posted",
  };
}

describe("toTransactionRows", () => {
  const context = {
    accountIdsByExternalId: new Map([["modelo-card", "account-1"]]),
    rules: [{ categoryId: groceries, descriptionContains: "supermercado" }],
    syncedAt,
  };

  test("swaps account external ids for stored ids and stamps the sync time", () => {
    const { rows } = toTransactionRows([imported("t1", "modelo-card")], context);

    expect(rows).toEqual([
      {
        externalId: "t1",
        accountId: "account-1",
        amount: { amount: -1_000n, currency: "BRL" },
        date: "2026-12-01",
        postingDate: null,
        description: "",
        counterparty: null,
        status: "posted",
        categoryId: null,
        providerTransfer: false,
        syncedAt,
      },
    ]);
  });

  test("keeps the provider's transfer mark", () => {
    const { rows } = toTransactionRows(
      [{ ...imported("t1", "modelo-card"), transfer: true }],
      context,
    );

    expect(rows[0]?.providerTransfer).toBe(true);
  });

  test("files a transaction under the provider's category when no rule matches", () => {
    const providerCategories = new Map([
      ["t1", { name: "Mercado" }],
      ["t2", { name: "Mercado" }],
    ]);
    const { rows } = toTransactionRows(
      [
        imported("t1", "modelo-card", "SUPERMERCADO BOM PREÇO"),
        imported("t2", "modelo-card", "feira"),
      ],
      { ...context, providerCategories, categoryIdsByName: new Map([["Mercado", "mercado-id"]]) },
    );

    expect(rows.map((row) => row.categoryId)).toEqual([groceries, "mercado-id"]);
  });

  test("suggests a category from the user's rules", () => {
    const { rows } = toTransactionRows(
      [imported("t1", "modelo-card", "SUPERMERCADO BOM PREÇO")],
      context,
    );

    expect(rows[0]?.categoryId).toBe(groceries);
  });

  test("skips and counts transactions on unknown accounts", () => {
    const result = toTransactionRows(
      [imported("t1", "modelo-card"), imported("t2", "closed-account")],
      context,
    );

    expect(result.rows.map((row) => row.externalId)).toEqual(["t1"]);
    expect(result.skipped).toBe(1);
  });

  test("keeps one row per external id", () => {
    const { rows } = toTransactionRows(
      [imported("t1", "modelo-card", "first"), imported("t1", "modelo-card", "latest")],
      context,
    );

    expect(rows.map((row) => row.description)).toEqual(["latest"]);
  });
});

describe("describeFailure", () => {
  test("keeps the connection status on transient failures", () => {
    expect(
      describeFailure({ kind: "unavailable", detail: "502" }).connectionStatus,
    ).toBeUndefined();
    expect(
      describeFailure({ kind: "rate_limited", retryAt: new Date("2026-12-03T13:00:00Z") }),
    ).toEqual({
      outcome: "rate_limited",
      detail: "Retry after 2026-12-03T13:00:00.000Z",
      retryAt: new Date("2026-12-03T13:00:00Z"),
      connectionStatus: undefined,
    });
  });

  test("flags connections the user must reconnect", () => {
    expect(describeFailure({ kind: "needs_reauthorization" }).connectionStatus).toBe(
      "needs_reauthorization",
    );
  });

  test("marks the connection failing when it can't be served at all", () => {
    expect(describeFailure({ kind: "connection_not_found" }).connectionStatus).toBe("failing");
    expect(describeFailure({ kind: "provider_not_configured", providerName: "missing" })).toEqual({
      outcome: "provider_not_configured",
      detail: 'No provider named "missing" is configured',
      retryAt: null,
      connectionStatus: "failing",
    });
  });
});

describe("isSyncDue", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const active = { status: "active" } as const;

  function run(outcome: SyncRun["outcome"], msAgo: number, retryAt: Date | null = null): SyncRun {
    const finishedAt = new Date(now.getTime() - msAgo);
    return {
      id: "run",
      connectionId: "connection",
      startedAt: finishedAt,
      finishedAt,
      outcome,
      detail: null,
      cursor: null,
      retryAt,
      accountsUpserted: 0,
      transactionsUpserted: 0,
      transactionsRemoved: 0,
    };
  }

  test("syncs a connection that has never synced", () => {
    expect(isSyncDue(active, { latest: undefined, latestSuccess: undefined }, now)).toBe(true);
  });

  test("waits while the last successful sync is recent", () => {
    const recent = run("synced", SYNC_INTERVAL_MS - 1);
    const old = run("synced", SYNC_INTERVAL_MS);

    expect(isSyncDue(active, { latest: recent, latestSuccess: recent }, now)).toBe(false);
    expect(isSyncDue(active, { latest: old, latestSuccess: old }, now)).toBe(true);
  });

  test("backs off after a failure, then retries", () => {
    const success = run("synced", 2 * SYNC_INTERVAL_MS);

    expect(
      isSyncDue(
        active,
        { latest: run("unavailable", FAILURE_BACKOFF_MS - 1), latestSuccess: success },
        now,
      ),
    ).toBe(false);
    expect(
      isSyncDue(
        active,
        { latest: run("unavailable", FAILURE_BACKOFF_MS), latestSuccess: success },
        now,
      ),
    ).toBe(true);
  });

  test("follows the provider's retry time after a rate limit", () => {
    expect(
      isSyncDue(
        active,
        {
          latest: run("rate_limited", 1000, new Date(now.getTime() + 1)),
          latestSuccess: undefined,
        },
        now,
      ),
    ).toBe(false);
    expect(
      isSyncDue(active, { latest: run("rate_limited", 1000, now), latestSuccess: undefined }, now),
    ).toBe(true);
  });

  test("never retries a connection that needs the user to authorize it again", () => {
    expect(
      isSyncDue(
        { status: "needs_reauthorization" },
        { latest: undefined, latestSuccess: undefined },
        now,
      ),
    ).toBe(false);
  });
});
