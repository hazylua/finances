import { describe, expect, test } from "vitest";

import type { Transaction } from "../transactions";
import { detectTransfers } from "../transfers";
import { sampleDataset } from "./sample-data";

const transactions: Transaction[] = [...sampleDataset.values()].flatMap((connection) =>
  connection.transactions.map(({ accountExternalId, ...transaction }) => ({
    ...transaction,
    id: transaction.externalId,
    accountId: accountExternalId,
    categoryId: null,
  })),
);

describe("sample dataset", () => {
  test("its transfers between own accounts are all detected, and nothing else", () => {
    expect(detectTransfers(transactions, [])).toEqual([
      { outflowId: "exemplo-002", inflowId: "modelo-001" },
      { outflowId: "modelo-002", inflowId: "modelo-108" },
      { outflowId: "exemplo-006", inflowId: "modelo-004" },
    ]);
  });

  test("account balances match the sum of their transactions", () => {
    const connections = [...sampleDataset.values()];
    const balances = connections.flatMap((connection) =>
      connection.accounts.map((account) => [account.externalId, account.balance.amount]),
    );
    const totals = connections.flatMap((connection) =>
      connection.accounts.map((account) => [
        account.externalId,
        connection.transactions
          .filter((transaction) => transaction.accountExternalId === account.externalId)
          .reduce((sum, transaction) => sum + transaction.amount.amount, 0n),
      ]),
    );

    expect(totals).toEqual(balances);
  });
});
