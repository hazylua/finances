import type { Category } from "../categories";
import { monthOf, type LocalDate } from "../shared/dates";
import { addMoney, subtractMoney, sumMoney, zeroMoney, type Money } from "../shared/money";
import type { ClassifiedTransaction } from "../transactions";
import { compareBigints, merchantKey, merchantName, merchantSearch } from "./rules";

export type MonthSummary = {
  month: string;
  income: Money;
  expenses: Money;
  net: Money;
  savingsRate: number | null;
};

export type CategoryTrend = {
  categoryId: string | null;
  categoryName: string | null;
  months: Money[];
  total: Money;
  average: Money | null;
};

export type SpendingTrend = {
  currency: string;
  months: string[];
  completeMonths: number;
  categories: CategoryTrend[];
  summaries: MonthSummary[];
  average: Omit<MonthSummary, "month"> | null;
};

export function spendingTrends(
  transactions: readonly ClassifiedTransaction[],
  categories: readonly Category[],
  months: readonly string[],
  today: LocalDate,
): SpendingTrend[] {
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const firstMonth = transactions.reduce<string | null>((first, transaction) => {
    const month = monthOf(transaction.date);
    return first === null || month < first ? month : first;
  }, null);
  months = months.filter((month) => firstMonth !== null && month >= firstMonth);
  const index = new Map(months.map((month, position) => [month, position]));
  const currentMonth = monthOf(today);
  const completeMonths = months.filter((month) => month < currentMonth).length;
  type Totals = {
    income: Money[];
    expenses: Money[];
    categories: Map<string, { id: string | null; months: Money[] }>;
  };
  const byCurrency = new Map<string, Totals>();
  const blank = (currency: string) => months.map(() => zeroMoney(currency));

  for (const transaction of transactions) {
    const entry = transaction.cashFlow;
    const position = index.get(monthOf(transaction.date));
    if (entry.kind === "transfer" || position === undefined) continue;
    const { currency } = entry.amount;
    let totals = byCurrency.get(currency);
    if (totals === undefined) {
      totals = { income: blank(currency), expenses: blank(currency), categories: new Map() };
      byCurrency.set(currency, totals);
    }
    if (entry.kind === "income") {
      addAt(totals.income, position, entry.amount);
      continue;
    }
    addAt(totals.expenses, position, entry.amount);
    const key = transaction.categoryId ?? "";
    let row = totals.categories.get(key);
    if (row === undefined) {
      row = { id: transaction.categoryId, months: blank(currency) };
      totals.categories.set(key, row);
    }
    addAt(row.months, position, entry.amount);
  }

  return [...byCurrency]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([currency, totals]) => {
      const zero = zeroMoney(currency);
      const summaries = months.map((month, position) =>
        summary(month, totals.income[position] ?? zero, totals.expenses[position] ?? zero),
      );
      const rows = [...totals.categories.values()].map((row): CategoryTrend => {
        const total = sumMoney(row.months, currency);
        return {
          categoryId: row.id,
          categoryName: row.id === null ? null : (names.get(row.id) ?? null),
          months: row.months,
          total,
          average: mean(row.months.slice(0, completeMonths), currency),
        };
      });
      const complete = summaries.slice(0, completeMonths);
      const income = mean(
        complete.map((month) => month.income),
        currency,
      );
      const expenses = mean(
        complete.map((month) => month.expenses),
        currency,
      );
      const average = income === null || expenses === null ? null : rates(income, expenses);
      return {
        currency,
        months: [...months],
        completeMonths,
        categories: rows.toSorted(
          (a, b) =>
            compareBigints(b.total.amount, a.total.amount) ||
            (a.categoryName ?? "").localeCompare(b.categoryName ?? ""),
        ),
        summaries,
        average,
      };
    });
}

export type MerchantTotal = {
  key: string;
  merchant: string;
  search: string;
  currency: string;
  total: Money;
  count: number;
  average: Money;
  firstDate: LocalDate;
  lastDate: LocalDate;
  monthCount: number;
  categoryId: string | null;
};

export type MerchantSpending = {
  currency: string;
  total: Money;
  merchants: MerchantTotal[];
  other: { count: number; total: Money } | null;
};

export function merchantSpending(
  transactions: readonly ClassifiedTransaction[],
  limit = 25,
): MerchantSpending[] {
  type Group = {
    charges: ClassifiedTransaction[];
    total: Money;
  };
  const groups = new Map<string, Group>();
  for (const transaction of transactions) {
    const entry = transaction.cashFlow;
    if (entry.kind !== "expense") continue;
    const key = merchantKey(merchantName(transaction));
    if (key === "") continue;
    const id = `${entry.amount.currency}\u0000${key}`;
    const group = groups.get(id) ?? { charges: [], total: zeroMoney(entry.amount.currency) };
    group.charges.push(transaction);
    group.total = addMoney(group.total, entry.amount);
    groups.set(id, group);
  }

  const byCurrency = new Map<string, MerchantTotal[]>();
  for (const [id, group] of groups) {
    const [currency, key] = id.split("\u0000") as [string, string];
    const sorted = group.charges.toSorted((a, b) => a.date.localeCompare(b.date));
    const [first] = sorted;
    const latest = sorted.at(-1);
    if (first === undefined || latest === undefined) continue;
    const name = merchantName(latest);
    const list = byCurrency.get(currency) ?? [];
    list.push({
      key,
      merchant: name,
      search: merchantSearch(name),
      currency,
      total: group.total,
      count: sorted.length,
      average: { amount: group.total.amount / BigInt(sorted.length), currency },
      firstDate: first.date,
      lastDate: latest.date,
      monthCount: new Set(sorted.map((charge) => monthOf(charge.date))).size,
      categoryId: mostCommon(sorted.map((charge) => charge.categoryId)),
    });
    byCurrency.set(currency, list);
  }

  return [...byCurrency]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([currency, list]) => {
      const ranked = list.toSorted(
        (a, b) =>
          compareBigints(b.total.amount, a.total.amount) || a.merchant.localeCompare(b.merchant),
      );
      const rest = ranked.slice(limit);
      return {
        currency,
        total: sumMoney(
          ranked.map((row) => row.total),
          currency,
        ),
        merchants: ranked.slice(0, limit),
        other:
          rest.length === 0
            ? null
            : {
                count: rest.length,
                total: sumMoney(
                  rest.map((row) => row.total),
                  currency,
                ),
              },
      };
    });
}

function summary(month: string, income: Money, expenses: Money): MonthSummary {
  return { month, ...rates(income, expenses) };
}

function rates(income: Money, expenses: Money): Omit<MonthSummary, "month"> {
  const net = subtractMoney(income, expenses);
  return {
    income,
    expenses,
    net,
    savingsRate: income.amount > 0n ? Number(net.amount) / Number(income.amount) : null,
  };
}

function addAt(list: Money[], position: number, amount: Money): void {
  list[position] = addMoney(list[position] ?? zeroMoney(amount.currency), amount);
}

function mean(values: readonly Money[], currency: string): Money | null {
  if (values.length === 0) return null;
  return { amount: sumMoney(values, currency).amount / BigInt(values.length), currency };
}

function mostCommon<T>(values: readonly T[]): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}
