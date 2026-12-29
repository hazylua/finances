import { describe, expect, test } from "vitest";

import type { Category, CategoryKind } from "../categories";
import {
  classifyTransactions,
  type CashFlowContext,
  type ClassifiedTransaction,
  type Transaction,
} from "../transactions";
import {
  balanceHistory,
  cashFlowTotals,
  categoryTotals,
  customReport,
  customReportFromSearchParams,
  customReportToSearchParams,
  dailyNetPosition,
  monthlyCashFlow,
  NO_CATEGORY_KEY,
  OTHER_ROW_KEY,
  recurringPayments,
  REPORT_GROUP_LIMIT,
  usuallyByNow,
  monthSpendingByDay,
  withReportFilter,
  type GroupNames,
} from "./rules";
import type { CustomReportSpec } from "./types";

const groceries = "11111111-1111-4111-8111-111111111111";
const salary = "22222222-2222-4222-8222-222222222222";

function transaction(
  id: string,
  amount: bigint,
  date: string,
  categoryId: string | null,
  currency = "BRL",
): Transaction {
  return {
    id,
    accountId: "account",
    externalId: `ext-${id}`,
    amount: { amount, currency },
    date,
    postingDate: null,
    description: "",
    counterparty: null,
    status: "posted",
    categoryId,
  };
}

function classify(
  transactions: Transaction[],
  transferTransactionIds: string[] = [],
): ClassifiedTransaction[] {
  return classifyTransactions(transactions, context(transferTransactionIds));
}

function context(transferTransactionIds: string[] = []): CashFlowContext {
  return {
    categoryKinds: new Map<string, CategoryKind>([
      [groceries, "expense"],
      [salary, "income"],
    ]),
    transferTransactionIds: new Set(transferTransactionIds),
  };
}

const brl = (amount: bigint) => ({ amount, currency: "BRL" });

function coffee(id: string): Transaction {
  return { ...transaction(id, -650n, "2026-11-10", groceries), description: "Café Central" };
}

describe("monthlyCashFlow", () => {
  test("totals income, expenses and net per month", () => {
    const rows = monthlyCashFlow(
      classify([
        transaction("salary", 500_000n, "2026-11-05", salary),
        transaction("market", -45_210n, "2026-11-08", groceries),
        transaction("bakery", -8_990n, "2026-11-30", groceries),
        transaction("market2", -30_000n, "2026-12-01", groceries),
      ]),
    );

    expect(rows).toEqual([
      {
        currency: "BRL",
        month: "2026-11",
        income: brl(500_000n),
        expenses: brl(54_200n),
        net: brl(445_800n),
      },
      {
        currency: "BRL",
        month: "2026-12",
        income: brl(0n),
        expenses: brl(30_000n),
        net: brl(-30_000n),
      },
    ]);
  });

  test("a refund reduces expenses instead of adding income", () => {
    const rows = monthlyCashFlow(
      classify([
        transaction("purchase", -10_000n, "2026-11-08", groceries),
        transaction("refund", 4_500n, "2026-11-14", groceries),
      ]),
    );

    expect(rows).toEqual([
      {
        currency: "BRL",
        month: "2026-11",
        income: brl(0n),
        expenses: brl(5_500n),
        net: brl(-5_500n),
      },
    ]);
  });

  test("a fully reversed purchase nets to zero", () => {
    const rows = monthlyCashFlow(
      classify([
        transaction("purchase", -7_990n, "2026-11-08", groceries),
        transaction("reversal", 7_990n, "2026-11-09", groceries),
      ]),
    );

    expect(rows[0]?.expenses).toEqual(brl(0n));
    expect(rows[0]?.income).toEqual(brl(0n));
  });

  test("leaves transfers out", () => {
    const rows = monthlyCashFlow(
      classify(
        [
          transaction("out", -200_000n, "2026-11-06", null),
          transaction("in", 200_000n, "2026-11-06", null),
          transaction("market", -1_000n, "2026-11-06", groceries),
        ],
        ["out", "in"],
      ),
    );

    expect(rows).toEqual([
      {
        currency: "BRL",
        month: "2026-11",
        income: brl(0n),
        expenses: brl(1_000n),
        net: brl(-1_000n),
      },
    ]);
  });

  test("keeps currencies apart, sorted by currency then month", () => {
    const rows = monthlyCashFlow(
      classify([
        transaction("usd", -1_500n, "2026-11-10", groceries, "USD"),
        transaction("brl-dec", -2_000n, "2026-12-10", groceries),
        transaction("brl-nov", -1_000n, "2026-11-10", groceries),
      ]),
    );

    expect(rows.map((row) => [row.currency, row.month, row.expenses.amount])).toEqual([
      ["BRL", "2026-11", 1_000n],
      ["BRL", "2026-12", 2_000n],
      ["USD", "2026-11", 1_500n],
    ]);
  });

  test("puts a transaction on the last day of the year in December", () => {
    const rows = monthlyCashFlow(classify([transaction("nye", -500n, "2026-12-31", groceries)]));

    expect(rows.map((row) => row.month)).toEqual(["2026-12"]);
  });

  test("counts a card purchase in the month it was made, not the month it posted", () => {
    const rows = monthlyCashFlow(
      classify([
        { ...transaction("late", -9_000n, "2026-11-30", groceries), postingDate: "2026-12-02" },
      ]),
    );

    expect(rows.map((row) => [row.month, row.expenses])).toEqual([["2026-11", brl(9_000n)]]);
  });

  test("counts two purchases that look alike as two, since only the provider id says they repeat", () => {
    const rows = monthlyCashFlow(classify([coffee("first"), coffee("second")]));

    expect(rows[0]?.expenses).toEqual(brl(1_300n));
  });

  test("shows a month with only a refund as negative expenses", () => {
    const rows = monthlyCashFlow(
      classify([
        transaction("purchase", -10_000n, "2026-11-28", groceries),
        transaction("refund", 10_000n, "2026-12-03", groceries),
      ]),
    );

    expect(rows.map((row) => [row.month, row.expenses, row.net])).toEqual([
      ["2026-11", brl(10_000n), brl(-10_000n)],
      ["2026-12", brl(-10_000n), brl(10_000n)],
    ]);
  });

  test("returns no rows when there is nothing but transfers", () => {
    const rows = monthlyCashFlow(
      classify([transaction("out", -100n, "2026-11-06", null)], ["out"]),
    );

    expect(rows).toEqual([]);
  });
});

describe("cashFlowTotals", () => {
  test("totals income, expenses and net over every month, per currency", () => {
    const totals = cashFlowTotals(
      classify([
        transaction("salary", 500_000n, "2026-11-05", salary),
        transaction("market", -45_210n, "2026-11-08", groceries),
        transaction("market2", -30_000n, "2026-12-01", groceries),
        transaction("usd", -1_500n, "2026-11-10", groceries, "USD"),
      ]),
    );

    expect(totals).toEqual([
      { currency: "BRL", income: brl(500_000n), expenses: brl(75_210n), net: brl(424_790n) },
      {
        currency: "USD",
        income: { amount: 0n, currency: "USD" },
        expenses: { amount: 1_500n, currency: "USD" },
        net: { amount: -1_500n, currency: "USD" },
      },
    ]);
  });

  test("returns no totals for transfers alone", () => {
    expect(
      cashFlowTotals(classify([transaction("out", -100n, "2026-11-06", null)], ["out"])),
    ).toEqual([]);
  });
});

describe("categoryTotals", () => {
  const categories: Category[] = [
    { id: groceries, name: "Mercado", kind: "expense" },
    { id: salary, name: "Salário", kind: "income" },
  ];

  test("totals each category, expenses first and largest first", () => {
    const rows = categoryTotals(
      classify([
        transaction("salary", 500_000n, "2026-11-05", salary),
        transaction("market", -45_210n, "2026-11-08", groceries),
        transaction("bakery", -8_990n, "2026-11-30", groceries),
        transaction("fuel", -83_550n, "2026-11-18", null),
      ]),
      categories,
    );

    expect(rows).toEqual([
      {
        currency: "BRL",
        kind: "expense",
        categoryId: null,
        categoryName: null,
        total: brl(83_550n),
        transactionCount: 1,
      },
      {
        currency: "BRL",
        kind: "expense",
        categoryId: groceries,
        categoryName: "Mercado",
        total: brl(54_200n),
        transactionCount: 2,
      },
      {
        currency: "BRL",
        kind: "income",
        categoryId: salary,
        categoryName: "Salário",
        total: brl(500_000n),
        transactionCount: 1,
      },
    ]);
  });

  test("nets refunds against their expense category", () => {
    const rows = categoryTotals(
      classify([
        transaction("purchase", -10_000n, "2026-11-09", groceries),
        transaction("refund", 4_500n, "2026-11-14", groceries),
      ]),
      categories,
    );

    expect(rows.map((row) => [row.categoryName, row.total.amount])).toEqual([["Mercado", 5_500n]]);
  });

  test("keeps uncategorized income and expenses apart", () => {
    const rows = categoryTotals(
      classify([
        transaction("refund", 4_500n, "2026-11-14", null),
        transaction("fuel", -83_550n, "2026-11-18", null),
      ]),
      categories,
    );

    expect(rows.map((row) => [row.kind, row.categoryId, row.total.amount])).toEqual([
      ["expense", null, 83_550n],
      ["income", null, 4_500n],
    ]);
  });

  test("leaves transfers out", () => {
    expect(
      categoryTotals(
        classify([transaction("out", -100n, "2026-11-06", null)], ["out"]),
        categories,
      ),
    ).toEqual([]);
  });
});

const checking = "33333333-3333-4333-8333-333333333333";
const savings = "44444444-4444-4444-8444-444444444444";
const card = "55555555-5555-4555-8555-555555555555";
const bank = "66666666-6666-4666-8666-666666666666";
const fintech = "77777777-7777-4777-8777-777777777777";

const names: GroupNames = {
  categories: new Map([
    [groceries, "Groceries"],
    [salary, "Salary"],
  ]),
  accounts: new Map([
    [checking, "Checking"],
    [savings, "Savings"],
    [card, "Card"],
  ]),
  institutions: new Map([
    [bank, "Bank"],
    [fintech, "Fintech"],
  ]),
  institutionByAccount: new Map([
    [checking, bank],
    [savings, bank],
    [card, fintech],
  ]),
};

function spending(
  id: string,
  amount: bigint,
  date: string,
  details: Partial<
    Pick<Transaction, "accountId" | "categoryId" | "description" | "counterparty">
  > = {},
): Transaction {
  return { ...transaction(id, amount, date, groceries), accountId: checking, ...details };
}

function spec(overrides: Partial<CustomReportSpec> = {}): CustomReportSpec {
  return { filter: {}, measure: "expenses", groupBy: "category", ...overrides };
}

describe("customReport", () => {
  test("adds up expenses per category, largest first, with refunds netted and transfers left out", () => {
    const report = customReport(
      spec(),
      classify(
        [
          spending("market", -45_000n, "2026-11-08"),
          spending("refund", 5_000n, "2026-11-09"),
          spending("unknown", -60_000n, "2026-11-10", { categoryId: null }),
          transaction("salary", 500_000n, "2026-11-05", salary),
          spending("to-savings", -100_000n, "2026-11-06", { categoryId: null }),
        ],
        ["to-savings"],
      ),
      null,
      names,
    );

    expect(
      report.rows.map((row) => [row.key, row.label, row.current, row.transactionCount]),
    ).toEqual([
      [NO_CATEGORY_KEY, null, brl(60_000n), 1],
      [groceries, "Groceries", brl(40_000n), 2],
    ]);
    expect(report.totals).toEqual([{ currency: "BRL", current: brl(100_000n), previous: null }]);
    expect(report.periods).toBeNull();
  });

  test("links each row to its transactions under the same filter", () => {
    const report = customReport(
      spec({ filter: { from: "2026-11-01", to: "2026-11-30" } }),
      classify([
        spending("market", -45_000n, "2026-11-08"),
        spending("unknown", -60_000n, "2026-11-10", { categoryId: null }),
      ]),
      null,
      names,
    );

    expect(report.rows.map((row) => row.filter)).toEqual([
      { from: "2026-11-01", to: "2026-11-30", categoryIds: [null], kinds: ["expense"] },
      { from: "2026-11-01", to: "2026-11-30", categoryIds: [groceries], kinds: ["expense"] },
    ]);
  });

  test("nets income against expenses, so a group can go negative", () => {
    const report = customReport(
      spec({ measure: "net", groupBy: "account" }),
      classify([
        spending("salary", 500_000n, "2026-11-05", { categoryId: salary }),
        spending("market", -45_000n, "2026-11-08"),
        spending("card", -90_000n, "2026-11-09", { accountId: card }),
      ]),
      null,
      names,
    );

    expect(report.rows.map((row) => [row.label, row.current])).toEqual([
      ["Checking", brl(455_000n)],
      ["Card", brl(-90_000n)],
    ]);
    expect(report.rows[1]?.filter).toEqual({ accountIds: [card], kinds: ["income", "expense"] });
  });

  test("by month, lists every month of the range in order, empty ones included", () => {
    const report = customReport(
      spec({ groupBy: "month", filter: { from: "2026-09-15", to: "2026-11-30" } }),
      classify([
        spending("november", -2_000n, "2026-11-02"),
        spending("september", -1_000n, "2026-09-20"),
      ]),
      null,
      names,
    );

    expect(report.rows.map((row) => [row.key, row.current])).toEqual([
      ["2026-09", brl(1_000n)],
      ["2026-10", brl(0n)],
      ["2026-11", brl(2_000n)],
    ]);
    expect(report.rows[0]?.filter).toEqual({
      from: "2026-09-15",
      to: "2026-09-30",
      kinds: ["expense"],
    });
  });

  test("compares each category with the same dates a year earlier", () => {
    const report = customReport(
      spec({ filter: { from: "2026-11-01", to: "2026-11-30" }, compareWith: "previous-year" }),
      classify([spending("now", -50_000n, "2026-11-08")]),
      classify([
        spending("then", -40_000n, "2025-11-08"),
        spending("gone", -7_000n, "2025-11-20", { categoryId: null }),
      ]),
      names,
    );

    expect(report.periods).toEqual({
      current: { from: "2026-11-01", to: "2026-11-30" },
      previous: { from: "2025-11-01", to: "2025-11-30" },
    });
    expect(report.rows.map((row) => [row.key, row.current, row.previous])).toEqual([
      [groceries, brl(50_000n), brl(40_000n)],
      [NO_CATEGORY_KEY, brl(0n), brl(7_000n)],
    ]);
    expect(report.totals).toEqual([
      { currency: "BRL", current: brl(50_000n), previous: brl(47_000n) },
    ]);
  });

  test("by month, puts the previous period's months on the rows they are compared with", () => {
    const report = customReport(
      spec({
        groupBy: "month",
        filter: { from: "2026-10-01", to: "2026-11-30" },
        compareWith: "previous-period",
      }),
      classify([
        spending("october", -1_000n, "2026-10-10"),
        spending("november", -2_000n, "2026-11-10"),
      ]),
      classify([
        spending("august", -300n, "2026-08-31"),
        spending("september", -400n, "2026-09-01"),
      ]),
      names,
    );

    expect(report.rows.map((row) => [row.key, row.current, row.previous])).toEqual([
      ["2026-10", brl(1_000n), brl(300n)],
      ["2026-11", brl(2_000n), brl(400n)],
    ]);
  });

  test("groups merchants by counterparty, else description, ignoring case and accents", () => {
    const report = customReport(
      spec({ groupBy: "merchant" }),
      classify([
        spending("a", -1_000n, "2026-11-01", { description: "Padaria São João" }),
        spending("b", -2_000n, "2026-11-02", { description: "PADARIA SAO JOAO " }),
        spending("c", -500n, "2026-11-03", { description: "PIX ENVIADO", counterparty: "Maria" }),
      ]),
      null,
      names,
    );

    expect(report.rows.map((row) => [row.key, row.label, row.current])).toEqual([
      ["padaria sao joao", "Padaria São João", brl(3_000n)],
      ["maria", "Maria", brl(500n)],
    ]);
    expect(report.rows[1]?.filter).toEqual({ search: "Maria", kinds: ["expense"] });
  });

  test("leaves a merchant with no counterparty and an empty description unnamed and unlinked", () => {
    const report = customReport(
      spec({ groupBy: "merchant" }),
      classify([spending("blank", -1_000n, "2026-11-01", { description: "  " })]),
      null,
      names,
    );

    expect(report.rows.map((row) => [row.key, row.label, row.filter])).toEqual([["", null, null]]);
  });

  test("by month over a single month, gives one row", () => {
    const report = customReport(
      spec({ groupBy: "month", filter: { from: "2026-12-31", to: "2026-12-31" } }),
      classify([spending("nye", -500n, "2026-12-31")]),
      null,
      names,
    );

    expect(report.rows.map((row) => [row.key, row.current])).toEqual([["2026-12", brl(500n)]]);
  });

  test("adds up the smallest groups past the limit into one row with no link", () => {
    const merchants = Array.from({ length: REPORT_GROUP_LIMIT + 5 }, (_, index) =>
      spending(`m${index}`, -BigInt((index + 1) * 100), "2026-11-01", {
        description: `Merchant ${index}`,
      }),
    );

    const report = customReport(spec({ groupBy: "merchant" }), classify(merchants), null, names);

    expect(report.rows).toHaveLength(REPORT_GROUP_LIMIT);
    const other = report.rows.at(-1);
    expect(other).toMatchObject({
      key: OTHER_ROW_KEY,
      label: null,
      foldedGroups: 6,
      current: brl(2_100n),
      transactionCount: 6,
      filter: null,
    });
    expect(report.totals[0]?.current).toEqual(
      brl(BigInt(((REPORT_GROUP_LIMIT + 5) * (REPORT_GROUP_LIMIT + 6) * 100) / 2)),
    );
  });

  test("an institution row keeps to the accounts the filter picked", () => {
    const report = customReport(
      spec({ groupBy: "institution", filter: { accountIds: [checking, card] } }),
      classify([
        spending("a", -1_000n, "2026-11-01"),
        spending("b", -2_000n, "2026-11-02", { accountId: card }),
      ]),
      null,
      names,
    );

    expect(report.rows.map((row) => [row.label, row.filter])).toEqual([
      ["Fintech", { accountIds: [card], kinds: ["expense"] }],
      ["Bank", { accountIds: [checking], kinds: ["expense"] }],
    ]);
  });

  test("keeps currencies apart", () => {
    const report = customReport(
      spec(),
      classify([
        transaction("usd", -1_000n, "2026-11-01", groceries, "USD"),
        transaction("brl", -2_000n, "2026-11-01", groceries),
      ]),
      null,
      names,
    );

    expect(report.rows.map((row) => row.current)).toEqual([
      brl(2_000n),
      { amount: 1_000n, currency: "USD" },
    ]);
    expect(report.totals.map((total) => total.currency)).toEqual(["BRL", "USD"]);
  });

  test("an empty period gives no rows and no totals", () => {
    expect(customReport(spec(), [], null, names)).toEqual({
      spec: spec(),
      rows: [],
      totals: [],
      periods: null,
    });
  });
});

describe("custom report URL parameters", () => {
  test("round-trip a report, leaving defaults out", () => {
    const report = spec({
      filter: { from: "2026-11-01", to: "2026-11-30", kinds: ["expense"] },
      groupBy: "merchant",
      compareWith: "previous-year",
    });

    const params = customReportToSearchParams(report);

    expect(params.toString()).toBe(
      "from=2026-11-01&to=2026-11-30&kind=expense&group=merchant&compare=previous-year",
    );
    expect(customReportFromSearchParams(params)).toEqual({ spec: report, ignored: [] });
  });

  test("the default report has the same URL as its filter", () => {
    expect(customReportToSearchParams(spec({ filter: { search: "uber" } })).toString()).toBe(
      "q=uber",
    );
  });

  test("leaves out values it can't use, and a comparison without both dates", () => {
    expect(
      customReportFromSearchParams(
        new URLSearchParams("from=2026-11-01&measure=profit&group=month&compare=previous-year"),
      ),
    ).toEqual({
      spec: { filter: { from: "2026-11-01" }, measure: "expenses", groupBy: "month" },
      ignored: ["measure", "compare"],
    });
  });
});

describe("withReportFilter", () => {
  const comparing = spec({
    filter: { from: "2026-11-01", to: "2026-11-30" },
    compareWith: "previous-period",
  });

  test("keeps the comparison while both dates stay", () => {
    expect(withReportFilter(comparing, { from: "2026-10-01", to: "2026-11-30" })).toEqual({
      ...comparing,
      filter: { from: "2026-10-01", to: "2026-11-30" },
    });
  });

  test("drops the comparison when a date goes", () => {
    expect(withReportFilter(comparing, { from: "2026-11-01" })).toEqual({
      filter: { from: "2026-11-01" },
      measure: "expenses",
      groupBy: "category",
    });
  });
});

function account(id: string, name: string, balance: bigint, currency = "BRL") {
  return { id, name, balance: { amount: balance, currency } };
}

function movement(accountId: string, amount: bigint, date: string, currency = "BRL") {
  return { accountId, amount: { amount, currency }, date };
}

describe("balanceHistory", () => {
  const months = ["2026-09", "2026-10", "2026-11", "2026-12"];
  test("takes later transactions off the current balance, month by month", () => {
    const history = balanceHistory(
      [account(checking, "Checking", 100_000n)],
      [
        movement(checking, 500_000n, "2026-10-05"),
        movement(checking, -300_000n, "2026-10-31"),
        movement(checking, -450_000n, "2026-11-01"),
        movement(checking, 50_000n, "2026-12-02"),
      ],
      months,
    );

    expect(history.accounts).toEqual([
      {
        accountId: checking,
        name: "Checking",
        currency: "BRL",
        points: [
          { month: "2026-10", balance: brl(500_000n) },
          { month: "2026-11", balance: brl(50_000n) },
          { month: "2026-12", balance: brl(100_000n) },
        ],
      },
    ]);
  });

  test("sums accounts only over the months every one of them covers", () => {
    const history = balanceHistory(
      [account(checking, "Checking", 100_000n), account(card, "Card", -20_000n)],
      [movement(checking, -1_000n, "2026-09-10"), movement(card, -20_000n, "2026-11-15")],
      months,
    );

    expect(history.netPosition).toEqual([
      {
        currency: "BRL",
        points: [
          { month: "2026-11", balance: brl(80_000n) },
          { month: "2026-12", balance: brl(80_000n) },
        ],
      },
    ]);
  });

  test("over a single month, gives the current balance", () => {
    const history = balanceHistory(
      [account(checking, "Checking", 5_000n)],
      [movement(checking, -1_000n, "2026-12-01")],
      ["2026-12"],
    );

    expect(history.accounts[0]?.points).toEqual([{ month: "2026-12", balance: brl(5_000n) }]);
    expect(history.netPosition[0]?.points).toEqual([{ month: "2026-12", balance: brl(5_000n) }]);
  });

  test("counts a transaction on the last day of a month in that month's balance", () => {
    const history = balanceHistory(
      [account(checking, "Checking", 0n)],
      [movement(checking, 1_000n, "2026-11-30"), movement(checking, -1_000n, "2026-12-01")],
      ["2026-11", "2026-12"],
    );

    expect(history.accounts[0]?.points).toEqual([
      { month: "2026-11", balance: brl(1_000n) },
      { month: "2026-12", balance: brl(0n) },
    ]);
  });

  test("an account with no transactions only has the last month", () => {
    const history = balanceHistory([account(savings, "Savings", 7_000n)], [], months);

    expect(history.accounts[0]?.points).toEqual([{ month: "2026-12", balance: brl(7_000n) }]);
  });

  test("skips transactions in another currency than the account's", () => {
    const history = balanceHistory(
      [account(card, "Card", -10_000n)],
      [movement(card, -5_000n, "2026-11-10"), movement(card, -2_000n, "2026-12-10", "USD")],
      months,
    );

    expect(history.accounts[0]?.points).toEqual([
      { month: "2026-11", balance: brl(-10_000n) },
      { month: "2026-12", balance: brl(-10_000n) },
    ]);
  });
});

describe("recurringPayments", () => {
  let nextId = 0;
  function charge(
    description: string,
    amount: bigint,
    date: string,
    overrides: Partial<Transaction> = {},
  ): Transaction {
    nextId += 1;
    return {
      ...transaction(`charge-${nextId}`, amount, date, null),
      description,
      ...overrides,
    };
  }

  function monthly(description: string, amount: bigint, dates: string[]): Transaction[] {
    return dates.map((date) => charge(description, amount, date));
  }

  const today = "2026-12-07";

  test("finds a monthly subscription and costs it per year", () => {
    const report = recurringPayments(
      classify(
        monthly("STREAMING.COM", -5_590n, ["2026-09-05", "2026-10-05", "2026-11-05", "2026-12-05"]),
      ),
      today,
    );

    expect(report.payments).toEqual([
      expect.objectContaining({
        merchant: "STREAMING.COM",
        cadence: "monthly",
        typicalAmount: { amount: 5_590n, currency: "BRL" },
        fixedAmount: true,
        yearlyCost: { amount: 67_080n, currency: "BRL" },
        chargeCount: 4,
        latestDate: "2026-12-05",
        nextDate: "2027-01-05",
        active: true,
        filter: { from: "2026-09-05", kinds: ["expense"], search: "streaming.com" },
      }),
    ]);
    expect(report.totals).toEqual([
      {
        currency: "BRL",
        activeCount: 1,
        yearlyCost: { amount: 67_080n, currency: "BRL" },
        monthlyCost: { amount: 5_590n, currency: "BRL" },
      },
    ]);
  });

  test("groups charges whose names differ only by dates or installment numbers", () => {
    const report = recurringPayments(
      classify([
        charge("LOJA X PARC 01/03", -10_000n, "2026-09-10"),
        charge("LOJA X PARC 02/03", -10_000n, "2026-10-10"),
        charge("LOJA X PARC 03/03", -10_000n, "2026-11-10"),
      ]),
      today,
    );

    expect(report.payments.map((payment) => [payment.merchant, payment.filter.search])).toEqual([
      ["LOJA X PARC 03/03", "loja x parc"],
    ]);
  });

  test("tolerates weekend shifts and one skipped month", () => {
    const report = recurringPayments(
      classify(
        monthly("Energia", -20_000n, [
          "2026-05-29",
          "2026-07-01",
          "2026-07-30",
          "2026-08-31",
          "2026-10-30",
          "2026-12-01",
        ]),
      ),
      today,
    );

    expect(report.payments.map((payment) => payment.cadence)).toEqual(["monthly"]);
  });

  test("keeps the day of the month when stepping to the next charge, or the month's last day", () => {
    const report = recurringPayments(
      classify(monthly("Gym", -9_900n, ["2026-08-31", "2026-09-30", "2026-10-31"])),
      "2026-11-05",
    );

    expect(report.payments[0]?.nextDate).toBe("2026-11-30");
  });

  test("flags a bill whose amount varies but stays near its typical amount", () => {
    const report = recurringPayments(
      classify([
        charge("Agua", -8_000n, "2026-09-12"),
        charge("Agua", -9_500n, "2026-10-12"),
        charge("Agua", -7_200n, "2026-11-12"),
      ]),
      today,
    );

    expect(report.payments[0]).toMatchObject({
      fixedAmount: false,
      typicalAmount: { amount: 8_000n, currency: "BRL" },
      latestAmount: { amount: 7_200n, currency: "BRL" },
    });
  });

  test("finds weekly, quarterly and yearly payments", () => {
    const report = recurringPayments(
      classify([
        ...monthly("Feira", -5_000n, ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]),
        ...monthly("Seguro", -30_000n, ["2026-03-15", "2026-06-15", "2026-09-15"]),
        ...monthly("Dominio", -4_000n, ["2025-08-01", "2026-08-01"]),
      ]),
      today,
    );

    expect(
      report.payments.map((payment) => [payment.merchant, payment.cadence, payment.active]),
    ).toEqual([
      ["Seguro", "quarterly", true],
      ["Dominio", "yearly", true],
      ["Feira", "weekly", false],
    ]);
  });

  test("marks a payment stopped once its next charge is overdue past the grace period", () => {
    const dates = ["2026-06-10", "2026-07-10", "2026-08-10"];
    const charges = classify(monthly("Musica", -2_190n, dates));

    expect(recurringPayments(charges, "2026-09-20").payments[0]?.active).toBe(true);
    expect(recurringPayments(charges, "2026-09-21").payments[0]?.active).toBe(false);
    expect(recurringPayments(charges, "2026-09-21").totals[0]?.activeCount).toBe(0);
  });

  test("splits a merchant billing two plans by amount", () => {
    const report = recurringPayments(
      classify([
        ...monthly("LOJA.COM/BILL", -990n, ["2026-09-03", "2026-10-03", "2026-11-03"]),
        ...monthly("LOJA.COM/BILL", -3_490n, ["2026-09-20", "2026-10-20", "2026-11-20"]),
      ]),
      today,
    );

    expect(
      report.payments.map((payment) => [
        payment.typicalAmount.amount,
        payment.filter.minAmount,
        payment.filter.maxAmount,
      ]),
    ).toEqual([
      [3_490n, "34.90", "34.90"],
      [990n, "9.90", "9.90"],
    ]);
  });

  test("leaves out irregular spending, too few charges, income and transfers", () => {
    const report = recurringPayments(
      classify(
        [
          ...monthly("iFood", -4_000n, ["2026-11-01", "2026-11-03", "2026-11-20", "2026-12-01"]),
          charge("Mercado", -5_000n, "2026-09-01"),
          charge("Mercado", -60_000n, "2026-10-01"),
          charge("Mercado", -9_000n, "2026-11-01"),
          charge("Mercado", -120_000n, "2026-12-01"),
          ...monthly("Filmes", -3_390n, ["2026-10-08", "2026-11-08"]),
          ...monthly("Salary", 800_000n, ["2026-09-05", "2026-10-05", "2026-11-05"]),
          charge("Pix", -100_000n, "2026-09-15", { id: "t1" }),
          charge("Pix", -100_000n, "2026-10-15", { id: "t2" }),
          charge("Pix", -100_000n, "2026-11-15", { id: "t3" }),
          charge("Anuidade", -10_000n, "2025-10-01"),
          charge("Anuidade", -12_000n, "2026-10-01"),
        ],
        ["t1", "t2", "t3"],
      ),
      today,
    );

    expect(report).toEqual({ payments: [], totals: [] });
  });

  test("uses the counterparty when the bank names one, and keeps currencies apart", () => {
    const report = recurringPayments(
      classify([
        ...["2026-09-01", "2026-10-01", "2026-11-01"].map((date) =>
          charge("COMPRA CARTAO", -1_000n, date, { counterparty: "Notas" }),
        ),
        ...["2026-09-01", "2026-10-01", "2026-11-01"].map((date) =>
          charge("COMPRA CARTAO", -1_000n, date, {
            counterparty: "Notas",
            amount: { amount: -1_000n, currency: "USD" },
          }),
        ),
      ]),
      today,
    );

    expect(report.payments.map((payment) => [payment.merchant, payment.currency])).toEqual([
      ["Notas", "BRL"],
      ["Notas", "USD"],
    ]);
    expect(report.totals.map((total) => total.currency)).toEqual(["BRL", "USD"]);
  });
});

describe("dailyNetPosition", () => {
  test("rebuilds each day's balance backwards from today, from the first transaction on", () => {
    const [position] = dailyNetPosition(
      [account(checking, "Checking", 100_000n), account(card, "Card", -20_000n)],
      [
        movement(checking, 50_000n, "2026-12-03"),
        movement(card, -20_000n, "2026-12-04"),
        movement(checking, -5_000n, "2026-12-04"),
      ],
      "2026-12-05",
    );

    expect(position?.start).toBe("2026-12-03");
    expect(position?.points.map((point) => [point.date, point.balance.amount])).toEqual([
      ["2026-12-03", 105_000n],
      ["2026-12-04", 80_000n],
      ["2026-12-05", 80_000n],
    ]);
  });

  test("starts no earlier than the limit, and today alone without transactions", () => {
    const [limited] = dailyNetPosition(
      [account(checking, "Checking", 100_000n)],
      [movement(checking, 50_000n, "2025-01-01")],
      "2026-12-05",
      3,
    );
    expect(limited?.start).toBe("2026-12-02");
    expect(limited?.points).toHaveLength(4);

    const [quiet] = dailyNetPosition([account(checking, "Checking", 100_000n)], [], "2026-12-05");
    expect(quiet?.points).toEqual([
      { date: "2026-12-05", balance: { amount: 100_000n, currency: "BRL" } },
    ]);
  });

  test("keeps one series per currency and skips transactions in another currency", () => {
    const positions = dailyNetPosition(
      [account(checking, "Checking", 100_000n), account(card, "Card", 5_000n, "USD")],
      [
        movement(checking, 1_000n, "2026-12-05", "USD"),
        movement(card, 1_000n, "2026-12-05", "USD"),
      ],
      "2026-12-05",
    );

    expect(positions.map((position) => position.currency)).toEqual(["BRL", "USD"]);
    expect(positions[0]?.points).toEqual([
      { date: "2026-12-05", balance: { amount: 100_000n, currency: "BRL" } },
    ]);
  });
});

function paid(id: string, description: string, amount: bigint, date: string): Transaction {
  return { ...transaction(id, amount, date, groceries), description };
}

describe("usuallyByNow", () => {
  test("lists last month's charges up to today's day that haven't come in this month", () => {
    const payments = usuallyByNow(
      classify([
        paid("rent-nov", "Rent 11/12", -120_000n, "2026-11-10"),
        paid("gym-nov", "Gym", -10_000n, "2026-11-05"),
        paid("gym-dec", "Gym", -10_000n, "2026-12-05"),
        paid("power-nov", "Power", -20_000n, "2026-11-25"),
        transaction("salary-nov", 800_000n, "2026-11-05", salary),
      ]),
      "2026-12-17",
    );

    expect(payments).toEqual([
      {
        merchant: "Rent 11/12",
        lastDate: "2026-11-10",
        lastAmount: { amount: 120_000n, currency: "BRL" },
        categoryId: groceries,
        filter: { from: "2026-11-10", to: "2026-11-10", kinds: ["expense"], search: "rent" },
      },
    ]);
  });

  test("matches a merchant across installment numbers and keeps the largest first", () => {
    const payments = usuallyByNow(
      classify([
        paid("energy-nov", "Energy 11/25", -18_000n, "2026-11-08"),
        paid("energy-dec", "Energy 12/25", -19_000n, "2026-12-08"),
        paid("phone-nov", "Phone", -9_000n, "2026-11-02"),
        paid("rent-nov", "Rent", -120_000n, "2026-11-01"),
      ]),
      "2026-12-10",
      1,
    );

    expect(payments.map((payment) => payment.merchant)).toEqual(["Rent"]);
  });

  test("ends last month's window on its last day when this month runs longer", () => {
    const payments = usuallyByNow(
      classify([paid("rent-nov", "Rent", -120_000n, "2026-11-30")]),
      "2026-12-31",
    );
    expect(payments.map((payment) => payment.lastDate)).toEqual(["2026-11-30"]);
  });
});

describe("monthSpendingByDay", () => {
  test("adds up this month's spending through today beside all of last month's", () => {
    const [byDay] = monthSpendingByDay(
      classify([
        paid("nov-2", "Market", -1_000n, "2026-11-02"),
        paid("nov-30", "Rent", -5_000n, "2026-11-30"),
        paid("dec-1", "Market", -300n, "2026-12-01"),
        paid("dec-3", "Market", -200n, "2026-12-03"),
        paid("dec-9", "Market", -900n, "2026-12-09"),
        transaction("salary", 800_000n, "2026-12-02", salary),
      ]),
      "2026-12-03",
    );

    expect(byDay?.currency).toBe("BRL");
    expect(byDay?.current.map((value) => value.amount)).toEqual([300n, 300n, 500n]);
    expect(byDay?.previous).toHaveLength(30);
    expect(byDay?.previous.slice(0, 3).map((value) => value.amount)).toEqual([0n, 1_000n, 1_000n]);
    expect(byDay?.previous.at(-1)?.amount).toBe(6_000n);
  });
});
