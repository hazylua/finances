import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { listAccountOverviews, listAccounts } from "../accounts";
import { insertCategorizationRule, insertCategory, listCategories } from "../categories";
import { seedSampleData } from "../fake-provider";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { listTransactions, transactions as transactionTable } from "../transactions";
import { correctTransfer } from "../transfers";
import { netPosition } from "../accounts/ui";
import {
  buildBalanceHistory,
  buildCashFlowReport,
  buildCustomReport,
  buildMonthlyCashFlow,
  buildOverview,
  buildRecurringPayments,
  listClassifiedTransactions,
  listTransactionPage,
  saveReport,
} from "./flows";
import { deleteSavedReport, listSavedReports } from "./store";

const db = createTestDatabase();
afterAll(() => db.$client.end());

beforeEach(async () => {
  await resetDatabase(db);
});

const brl = (amount: bigint) => ({ amount, currency: "BRL" });

function row(month: string, income: bigint, expenses: bigint) {
  return {
    currency: "BRL",
    month,
    income: brl(income),
    expenses: brl(expenses),
    net: brl(income - expenses),
  };
}

describe("buildMonthlyCashFlow", () => {
  test("totals the sample data, leaving out transfers between own accounts", async () => {
    await seedSampleData(db);

    expect(await buildMonthlyCashFlow(db, {})).toEqual([
      row("2026-11", 513_724n, 294_474n),
      row("2026-12", 500_000n, 6_790n),
    ]);
  });

  test("counts refunds in an expense category against expenses", async () => {
    const shopping = await insertCategory(db, { name: "Shopping", kind: "expense" });
    if (!shopping.ok) throw new Error("setup failed");
    for (const text of ["Loja Online", "Farmácia Central"]) {
      await insertCategorizationRule(db, {
        categoryId: shopping.value.id,
        descriptionContains: text,
      });
    }
    await seedSampleData(db);

    expect(await buildMonthlyCashFlow(db, {})).toEqual([
      row("2026-11", 501_234n, 281_984n),
      row("2026-12", 500_000n, 6_790n),
    ]);
  });

  test("keeps a transfer out when only one of its accounts is selected", async () => {
    await seedSampleData(db);
    const checking = (await listAccounts(db)).find((a) => a.externalId === "exemplo-checking");
    if (!checking) throw new Error("setup failed");

    expect(await buildMonthlyCashFlow(db, { accountIds: [checking.id] })).toEqual([
      row("2026-11", 500_000n, 138_734n),
      row("2026-12", 500_000n, 0n),
    ]);
  });

  test("limits the report to the date range", async () => {
    await seedSampleData(db);

    expect(await buildMonthlyCashFlow(db, { from: "2026-12-01", to: "2026-12-31" })).toEqual([
      row("2026-12", 500_000n, 6_790n),
    ]);
  });

  test("counts both sides of a rejected transfer as income and expense", async () => {
    await seedSampleData(db);
    const ids = new Map((await listTransactions(db)).map((t) => [t.externalId, t.id]));
    await correctTransfer(db, {
      outflowId: ids.get("exemplo-002") ?? "",
      inflowId: ids.get("modelo-001") ?? "",
      verdict: "rejected",
    });

    expect(await buildMonthlyCashFlow(db, {})).toEqual([
      row("2026-11", 713_724n, 494_474n),
      row("2026-12", 500_000n, 6_790n),
    ]);
  });
});

async function externalIds(filter: Parameters<typeof listClassifiedTransactions>[1]) {
  return (await listClassifiedTransactions(db, filter)).map((t) => t.externalId);
}

describe("transfer corrections in reports", () => {
  test("leaves out both legs of a transfer the user confirmed and the rule missed", async () => {
    await seedSampleData(db);
    const ids = new Map((await listTransactions(db)).map((t) => [t.externalId, t.id]));
    await correctTransfer(db, {
      outflowId: ids.get("exemplo-003") ?? "",
      inflowId: ids.get("modelo-003") ?? "",
      verdict: "confirmed",
    });

    expect(await buildMonthlyCashFlow(db, {})).toEqual([
      row("2026-11", 513_724n - 1_234n, 294_474n - 120_000n),
      row("2026-12", 500_000n, 6_790n),
    ]);
    const report = await buildCustomReport(db, {
      filter: { from: "2026-11-01", to: "2026-11-30" },
      measure: "expenses",
      groupBy: "category",
    });
    expect(report.rows.map((item) => item.label)).not.toContain("Rent");
  });
});

describe("listClassifiedTransactions", () => {
  test("filters by institution and kind, newest first", async () => {
    await seedSampleData(db);
    const modelo = (await listAccountOverviews(db)).find(
      (a) => a.institution.name === "Banco Modelo",
    );
    if (!modelo) throw new Error("setup failed");

    expect(
      await externalIds({ institutionIds: [modelo.institution.id], kinds: ["transfer"] }),
    ).toEqual(["modelo-004", "modelo-108", "modelo-002", "modelo-001"]);
  });

  test("finds a merchant's purchases and refunds by text", async () => {
    await seedSampleData(db);

    expect(await externalIds({ search: "loja online" })).toEqual(["modelo-104", "modelo-103"]);
  });

  test("finds uncategorized expenses", async () => {
    await seedSampleData(db);

    expect(await externalIds({ categoryIds: [null], kinds: ["expense"] })).toEqual([
      "modelo-109",
      "modelo-105",
      "modelo-103",
    ]);
  });

  test("keeps a transfer a transfer when its other leg is outside the dates", async () => {
    await seedSampleData(db);

    const transactions = await listClassifiedTransactions(db, { from: "2026-11-21" });

    expect(transactions.find((t) => t.externalId === "modelo-108")?.cashFlow).toEqual({
      kind: "transfer",
    });
  });
});

describe("buildCashFlowReport", () => {
  test("totals the sample data by currency and by category", async () => {
    await seedSampleData(db);
    const names = new Map((await listCategories(db)).map((c) => [c.name, c.id]));
    const category = (
      kind: "income" | "expense",
      name: string | null,
      total: bigint,
      transactionCount: number,
    ) => ({
      currency: "BRL",
      kind,
      categoryId: name === null ? null : names.get(name),
      categoryName: name,
      total: brl(total),
      transactionCount,
    });

    const report = await buildCashFlowReport(db, {});

    expect(report.totals).toEqual([
      {
        currency: "BRL",
        income: brl(1_013_724n),
        expenses: brl(301_264n),
        net: brl(712_460n),
      },
    ]);
    expect(report.months.map((month) => month.month)).toEqual(["2026-11", "2026-12"]);
    expect(report.categories).toEqual([
      category("expense", "Rent", 120_000n, 1),
      category("expense", "Fuel", 83_550n, 1),
      category("expense", "Food", 54_200n, 2),
      category("expense", null, 24_780n, 3),
      category("expense", "Utilities", 18_734n, 1),
      category("income", "Salary", 1_000_000n, 2),
      category("income", null, 12_490n, 2),
      category("income", "Interest", 1_234n, 1),
    ]);
  });
});

describe("listTransactionPage", () => {
  test("pages the filtered list and counts every match", async () => {
    await seedSampleData(db);
    const all = await listClassifiedTransactions(db, {});

    const first = await listTransactionPage(db, { filter: {}, pageIndex: 0, pageSize: 25 });

    expect(first.total).toBe(all.length);
    expect(first.rows.map((item) => item.id)).toEqual(all.slice(0, 25).map((item) => item.id));
  });

  test("sorts the whole list before cutting the page", async () => {
    await seedSampleData(db);

    const page = await listTransactionPage(db, {
      filter: { kinds: ["expense"] },
      sort: { column: "amount", direction: "asc" },
      pageIndex: 0,
      pageSize: 25,
    });

    expect(page.rows[0]?.description).toBe("PIX ENVIADO - IMOBILIARIA CENTRO");
  });
});

describe("buildCustomReport", () => {
  test("compares December with November from one load of the sample data", async () => {
    await seedSampleData(db);

    const report = await buildCustomReport(db, {
      filter: { from: "2026-12-01", to: "2026-12-31" },
      measure: "net",
      groupBy: "month",
      compareWith: "previous-period",
    });

    expect(report.periods).toEqual({
      current: { from: "2026-12-01", to: "2026-12-31" },
      previous: { from: "2026-11-01", to: "2026-11-30" },
    });
    expect(report.rows.map((item) => [item.key, item.current, item.previous])).toEqual([
      ["2026-12", brl(500_000n - 6_790n), brl(513_724n - 294_474n)],
    ]);
  });

  test("splits expenses by account, keeping transfers out of both periods", async () => {
    await seedSampleData(db);
    const accounts = await listAccountOverviews(db);

    const report = await buildCustomReport(db, {
      filter: {},
      measure: "expenses",
      groupBy: "account",
    });

    expect(report.totals).toEqual([{ currency: "BRL", current: brl(301_264n), previous: null }]);
    expect(new Set(report.rows.map((item) => item.label))).toEqual(
      new Set(
        accounts
          .filter((account) => report.rows.some((item) => item.key === account.id))
          .map((account) => account.name),
      ),
    );
  });
});

describe("saveReport", () => {
  test("stores the report as its URL parameters and lists reports by name", async () => {
    const saved = await saveReport(db, {
      name: "Spending this November",
      spec: {
        filter: { from: "2026-11-01", to: "2026-11-30" },
        measure: "expenses",
        groupBy: "merchant",
        compareWith: "previous-year",
      },
    });
    await saveReport(db, {
      name: "All income",
      spec: { filter: {}, measure: "income", groupBy: "category" },
    });

    expect(saved).toMatchObject({
      ok: true,
      value: {
        name: "Spending this November",
        query: "from=2026-11-01&to=2026-11-30&group=merchant&compare=previous-year",
      },
    });
    expect((await listSavedReports(db)).map((report) => [report.name, report.query])).toEqual([
      ["All income", "measure=income"],
      [
        "Spending this November",
        "from=2026-11-01&to=2026-11-30&group=merchant&compare=previous-year",
      ],
    ]);
  });

  test("refuses a name already in use", async () => {
    const report = {
      name: "Monthly",
      spec: { filter: {}, measure: "net", groupBy: "month" },
    } as const;
    await saveReport(db, report);

    expect(await saveReport(db, report)).toEqual({ ok: false, error: { kind: "name_taken" } });
  });

  test("deletes a report once", async () => {
    const saved = await saveReport(db, {
      name: "Temporary",
      spec: { filter: {}, measure: "expenses", groupBy: "category" },
    });
    if (!saved.ok) throw new Error("setup failed");

    expect(await deleteSavedReport(db, saved.value.id)).toBe(true);
    expect(await deleteSavedReport(db, saved.value.id)).toBe(false);
    expect(await listSavedReports(db)).toEqual([]);
  });
});

describe("buildBalanceHistory", () => {
  test("ends each account at its current balance and steps back through its transactions", async () => {
    await seedSampleData(db);
    const accounts = await listAccountOverviews(db);
    const transactions = await listTransactions(db);

    const history = await buildBalanceHistory(db, "2026-12-31", 3);

    expect(history.months).toEqual(["2026-11", "2026-12"]);
    for (const account of accounts) {
      const points = history.accounts.find((item) => item.accountId === account.id)?.points;
      const december = transactions
        .filter((item) => item.accountId === account.id && item.date >= "2026-12-01")
        .reduce((sum, item) => sum + item.amount.amount, 0n);
      expect(points?.map((point) => point.month)).toEqual(["2026-11", "2026-12"]);
      expect(points?.at(-1)?.balance).toEqual(account.balance);
      expect(points?.[0]?.balance).toEqual(brl(account.balance.amount - december));
    }
    expect(history.netPosition[0]?.points.at(-1)?.balance).toEqual(netPosition(accounts)[0]);
  });
});

describe("buildOverview", () => {
  test("covers this month through today, against the same days of last month", async () => {
    await seedSampleData(db);

    const overview = await buildOverview(db, "2026-12-31");

    expect(overview.thisMonth).toEqual([
      { currency: "BRL", income: brl(500_000n), expenses: brl(6_790n), net: brl(493_210n) },
    ]);
    expect(overview.spending.periods).toEqual({
      current: { from: "2026-12-01", to: "2026-12-31" },
      previous: { from: "2026-11-01", to: "2026-11-30" },
    });
    expect(overview.spending.totals).toEqual([
      { currency: "BRL", current: brl(6_790n), previous: brl(294_474n) },
    ]);
  });
});

describe("buildRecurringPayments", () => {
  test("finds a subscription across every transaction, leaving out the sample's one-off charges and transfers", async () => {
    await seedSampleData(db);
    const [account] = await listAccounts(db);
    if (account === undefined) throw new Error("setup failed");
    await db.insert(transactionTable).values(
      ["2026-09-12", "2026-10-12", "2026-11-12", "2026-12-12"].map((date, index) => ({
        accountId: account.id,
        externalId: `musica-${index}`,
        amount: -2_190n,
        currency: "BRL",
        date,
        postingDate: date,
        description: `MUSICA ${date.slice(5, 7)}/2026`,
        counterparty: null,
        status: "posted" as const,
        syncedAt: new Date(),
      })),
    );

    const report = await buildRecurringPayments(db, "2026-12-15");

    expect(report.payments).toEqual([
      expect.objectContaining({
        merchant: "MUSICA 12/2026",
        cadence: "monthly",
        accountId: account.id,
        active: true,
        nextDate: "2027-01-12",
        filter: { from: "2026-09-12", kinds: ["expense"], search: "musica" },
      }),
    ]);
    expect(report.totals[0]?.monthlyCost).toEqual(brl(2_190n));
  });
});
