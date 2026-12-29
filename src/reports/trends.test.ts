import { describe, expect, test } from "vitest";

import type { Category, CategoryKind } from "../categories";
import {
  classifyTransactions,
  type ClassifiedTransaction,
  type Transaction,
} from "../transactions";
import { merchantSpending, spendingTrends } from "./trends";

const groceries = "11111111-1111-4111-8111-111111111111";
const salary = "22222222-2222-4222-8222-222222222222";
const categories: Category[] = [
  { id: groceries, name: "Mercado", kind: "expense" },
  { id: salary, name: "Salário", kind: "income" },
];
const brl = (amount: bigint) => ({ amount, currency: "BRL" });

function transaction(
  id: string,
  amount: bigint,
  date: string,
  categoryId: string | null,
  description = "",
): Transaction {
  return {
    id,
    accountId: "account",
    externalId: `ext-${id}`,
    amount: brl(amount),
    date,
    postingDate: null,
    description,
    counterparty: null,
    status: "posted",
    categoryId,
  };
}

function classify(transactions: Transaction[], transfers: string[] = []): ClassifiedTransaction[] {
  return classifyTransactions(transactions, {
    categoryKinds: new Map<string, CategoryKind>([
      [groceries, "expense"],
      [salary, "income"],
    ]),
    transferTransactionIds: new Set(transfers),
  });
}

describe("spendingTrends", () => {
  const months = ["2026-10", "2026-11", "2026-12"];
  const history = classify(
    [
      transaction("salary-oct", 500_000n, "2026-10-05", salary),
      transaction("market-oct", -100_000n, "2026-10-08", groceries),
      transaction("salary-nov", 500_000n, "2026-11-05", salary),
      transaction("market-nov", -200_000n, "2026-11-08", groceries),
      transaction("fuel-nov", -50_000n, "2026-11-20", null),
      transaction("market-dec", -30_000n, "2026-12-03", groceries),
      transaction("move", -90_000n, "2026-12-04", null),
      transaction("old", -70_000n, "2026-09-30", groceries),
    ],
    ["move"],
  );

  test("puts each category's spending in its month, largest total first", () => {
    const [trend] = spendingTrends(history, categories, months, "2026-12-17");
    expect(trend?.categories.map((row) => [row.categoryName, row.months, row.total])).toEqual([
      ["Mercado", [brl(100_000n), brl(200_000n), brl(30_000n)], brl(330_000n)],
      [null, [brl(0n), brl(50_000n), brl(0n)], brl(50_000n)],
    ]);
  });

  test("leaves the month in progress out of averages", () => {
    const [trend] = spendingTrends(history, categories, months, "2026-12-17");
    expect(trend?.completeMonths).toBe(2);
    expect(trend?.categories[0]?.average).toEqual(brl(150_000n));
    expect(trend?.average).toEqual({
      income: brl(500_000n),
      expenses: brl(175_000n),
      net: brl(325_000n),
      savingsRate: 0.65,
    });
  });

  test("gives each month its savings rate, and none without income", () => {
    const [trend] = spendingTrends(history, categories, months, "2026-12-17");
    expect(trend?.summaries.map((month) => [month.month, month.savingsRate])).toEqual([
      ["2026-10", 0.8],
      ["2026-11", 0.5],
      ["2026-12", null],
    ]);
  });

  test("drops the months before the first transaction", () => {
    const [trend] = spendingTrends(
      history.filter((entry) => entry.date >= "2026-11-01"),
      categories,
      months,
      "2026-12-17",
    );
    expect(trend?.months).toEqual(["2026-11", "2026-12"]);
    expect(trend?.completeMonths).toBe(1);
  });

  test("has no average before any month has ended", () => {
    const [trend] = spendingTrends(history, categories, ["2026-12"], "2026-12-17");
    expect(trend?.average).toBeNull();
    expect(trend?.categories[0]?.average).toBeNull();
  });
});

describe("merchantSpending", () => {
  test("groups charges by merchant without installment numbers, largest first", () => {
    const [list] = merchantSpending(
      classify([
        transaction("a", -10_000n, "2026-11-01", groceries, "Mercado Bom 1/3"),
        transaction("b", -10_000n, "2026-12-01", groceries, "MERCADO BOM 2/3"),
        transaction("c", -5_000n, "2026-12-02", null, "Padaria"),
        transaction("d", 300_000n, "2026-12-05", salary, "Empresa"),
      ]),
    );
    expect(list?.total).toEqual(brl(25_000n));
    expect(
      list?.merchants.map((row) => [row.merchant, row.total, row.count, row.monthCount]),
    ).toEqual([
      ["MERCADO BOM 2/3", brl(20_000n), 2, 2],
      ["Padaria", brl(5_000n), 1, 1],
    ]);
    expect(list?.merchants[0]).toMatchObject({
      average: brl(10_000n),
      firstDate: "2026-11-01",
      lastDate: "2026-12-01",
      categoryId: groceries,
      search: "mercado bom",
    });
  });

  test("adds up the merchants past the limit", () => {
    const [list] = merchantSpending(
      classify([
        transaction("a", -3_000n, "2026-12-01", null, "Alpha"),
        transaction("b", -2_000n, "2026-12-01", null, "Beta"),
        transaction("c", -1_000n, "2026-12-01", null, "Gamma"),
      ]),
      1,
    );
    expect(list?.merchants.map((row) => row.merchant)).toEqual(["Alpha"]);
    expect(list?.other).toEqual({ count: 2, total: brl(3_000n) });
    expect(list?.total).toEqual(brl(6_000n));
  });
});
