import type { Account } from "../accounts";
import type { Category, CategoryKind } from "../categories";
import {
  addDays,
  addMonths,
  daysBetween,
  monthOf,
  monthRange,
  monthsIn,
  previousPeriod,
  sameRangeLastYear,
  type ClosedDateRange,
  type LocalDate,
} from "../shared/dates";
import {
  addMoney,
  negateMoney,
  subtractMoney,
  sumMoney,
  toDecimalString,
  zeroMoney,
  type Money,
} from "../shared/money";
import { foldForMatching } from "../shared/text";
import type { ClassifiedTransaction, FilterParam, Transaction } from "../transactions";
import {
  filterFromSearchParams,
  filterToSearchParams,
  updateFilter,
  type TransactionFilter,
  type TransactionKind,
} from "../transactions/ui";
import {
  DEFAULT_REPORT_SPEC,
  REPORT_COMPARISONS,
  REPORT_GROUPINGS,
  REPORT_MEASURES,
  type CustomReportSpec,
  type ReportMeasure,
} from "./types";

export type CashFlowTotals = {
  currency: string;
  income: Money;
  expenses: Money;
  net: Money;
};

export type MonthlyCashFlow = CashFlowTotals & {
  month: string;
};

export type CategoryTotal = {
  currency: string;
  kind: CategoryKind;
  categoryId: string | null;
  categoryName: string | null;
  total: Money;
  transactionCount: number;
};

export type CashFlowReport = {
  totals: CashFlowTotals[];
  months: MonthlyCashFlow[];
  categories: CategoryTotal[];
  historyStart?: LocalDate;
};

export function monthlyCashFlow(transactions: readonly ClassifiedTransaction[]): MonthlyCashFlow[] {
  return [...groupCashFlow(transactions, (transaction) => monthOf(transaction.date))].map(
    ([month, totals]) => ({ ...totals, month }),
  );
}

export function cashFlowTotals(transactions: readonly ClassifiedTransaction[]): CashFlowTotals[] {
  return [...groupCashFlow(transactions, () => "")].map(([, totals]) => totals);
}

export function categoryTotals(
  transactions: readonly ClassifiedTransaction[],
  categories: readonly Category[],
): CategoryTotal[] {
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const rows = new Map<string, CategoryTotal>();

  for (const transaction of transactions) {
    const entry = transaction.cashFlow;
    if (entry.kind === "transfer") {
      continue;
    }
    const { currency } = entry.amount;
    const key = `${currency} ${entry.kind} ${transaction.categoryId ?? ""}`;
    const row = rows.get(key) ?? {
      currency,
      kind: entry.kind,
      categoryId: transaction.categoryId,
      categoryName:
        transaction.categoryId === null ? null : (names.get(transaction.categoryId) ?? null),
      total: zeroMoney(currency),
      transactionCount: 0,
    };
    rows.set(key, {
      ...row,
      total: addMoney(row.total, entry.amount),
      transactionCount: row.transactionCount + 1,
    });
  }

  return [...rows.values()].toSorted(
    (a, b) =>
      a.currency.localeCompare(b.currency) ||
      a.kind.localeCompare(b.kind) ||
      compareBigints(b.total.amount, a.total.amount) ||
      (a.categoryName ?? "").localeCompare(b.categoryName ?? ""),
  );
}

export function cashFlowReport(
  transactions: readonly ClassifiedTransaction[],
  categories: readonly Category[],
): CashFlowReport {
  return {
    totals: cashFlowTotals(transactions),
    months: monthlyCashFlow(transactions),
    categories: categoryTotals(transactions, categories),
  };
}

function groupCashFlow(
  transactions: readonly ClassifiedTransaction[],
  groupOf: (transaction: ClassifiedTransaction) => string,
): [string, CashFlowTotals][] {
  const groups = new Map<string, { group: string; totals: CashFlowTotals }>();

  for (const transaction of transactions) {
    const entry = transaction.cashFlow;
    if (entry.kind === "transfer") {
      continue;
    }
    const { currency } = entry.amount;
    const group = groupOf(transaction);
    const key = `${currency} ${group}`;
    const totals = groups.get(key)?.totals ?? {
      currency,
      income: zeroMoney(currency),
      expenses: zeroMoney(currency),
      net: zeroMoney(currency),
    };
    const income = entry.kind === "income" ? addMoney(totals.income, entry.amount) : totals.income;
    const expenses =
      entry.kind === "expense" ? addMoney(totals.expenses, entry.amount) : totals.expenses;
    groups.set(key, {
      group,
      totals: { currency, income, expenses, net: subtractMoney(income, expenses) },
    });
  }

  return [...groups.values()]
    .toSorted(
      (a, b) =>
        a.totals.currency.localeCompare(b.totals.currency) || a.group.localeCompare(b.group),
    )
    .map(({ group, totals }) => [group, totals]);
}

export function comparedPeriods(
  spec: CustomReportSpec,
): { current: ClosedDateRange; previous: ClosedDateRange } | null {
  const { from, to } = spec.filter;
  if (spec.compareWith === undefined || from === undefined || to === undefined) {
    return null;
  }
  const current = { from, to };
  return {
    current,
    previous:
      spec.compareWith === "previous-year" ? sameRangeLastYear(current) : previousPeriod(current),
  };
}

// Postgres text can't hold a NUL character, so no stored merchant name folds to this key:
// https://www.postgresql.org/docs/current/datatype-character.html
export const OTHER_ROW_KEY = "\u0000other";

export const NO_CATEGORY_KEY = "none";

export const REPORT_GROUP_LIMIT = 20;

export type CustomReportRow = {
  currency: string;
  key: string;
  label: string | null;
  current: Money;
  previous: Money | null;
  transactionCount: number;
  foldedGroups?: number;
  filter: TransactionFilter | null;
};

export type CustomReportTotal = { currency: string; current: Money; previous: Money | null };

export type CustomReport = {
  spec: CustomReportSpec;
  rows: CustomReportRow[];
  totals: CustomReportTotal[];
  periods: { current: ClosedDateRange; previous: ClosedDateRange } | null;
};

export type GroupNames = {
  categories: ReadonlyMap<string, string>;
  accounts: ReadonlyMap<string, string>;
  institutions: ReadonlyMap<string, string>;
  institutionByAccount: ReadonlyMap<string, string>;
};

export function customReport(
  spec: CustomReportSpec,
  current: readonly ClassifiedTransaction[],
  previous: readonly ClassifiedTransaction[] | null,
  names: GroupNames,
): CustomReport {
  const periods = comparedPeriods(spec);
  const comparing = previous !== null;
  const monthOffset =
    periods === null
      ? 0
      : monthDistance(monthOf(periods.previous.from), monthOf(periods.current.from));
  const groups = new Map<string, MutableRow>();

  const rowFor = (transaction: ClassifiedTransaction, currency: string, shift: number) => {
    const group = reportGroupOf(spec.groupBy, transaction, names, shift);
    const mapKey = `${currency} ${group.key}`;
    let row = groups.get(mapKey);
    if (row === undefined) {
      row = {
        currency,
        key: group.key,
        label: group.label,
        current: zeroMoney(currency),
        previous: comparing ? zeroMoney(currency) : null,
        transactionCount: 0,
      };
      groups.set(mapKey, row);
    }
    return row;
  };

  for (const transaction of current) {
    const amount = measureOf(spec.measure, transaction);
    if (amount !== null) {
      const row = rowFor(transaction, amount.currency, 0);
      row.current = addMoney(row.current, amount);
      row.transactionCount += 1;
    }
  }
  for (const transaction of previous ?? []) {
    const amount = measureOf(spec.measure, transaction);
    if (amount !== null) {
      const row = rowFor(transaction, amount.currency, monthOffset);
      row.previous = addMoney(row.previous ?? zeroMoney(amount.currency), amount);
    }
  }

  const rows = [...groups.values()];
  const totals = [...new Set(rows.map((row) => row.currency))].toSorted().map((currency) => {
    const ofCurrency = rows.filter((row) => row.currency === currency);
    return {
      currency,
      current: sumRows(ofCurrency, "current", currency),
      previous: comparing ? sumRows(ofCurrency, "previous", currency) : null,
    };
  });

  const shaped =
    spec.groupBy === "month"
      ? withEveryMonth(rows, spec.filter, comparing)
      : totals.flatMap(({ currency }) =>
          foldSmallGroups(
            rows.filter((row) => row.currency === currency).toSorted(byLargest),
            comparing,
          ),
        );

  return {
    rows: shaped.map((row) => ({
      currency: row.currency,
      key: row.key,
      label: row.label,
      current: row.current,
      previous: row.previous,
      transactionCount: row.transactionCount,
      ...(row.foldedGroups === undefined ? {} : { foldedGroups: row.foldedGroups }),
      filter: isLinkable(spec, row) ? rowFilter(spec, row, names) : null,
    })),
    totals,
    periods,
    spec,
  };
}

type MutableRow = Omit<CustomReportRow, "filter">;

function isLinkable(spec: CustomReportSpec, row: MutableRow): boolean {
  return row.key !== OTHER_ROW_KEY && !(spec.groupBy === "merchant" && row.label === null);
}

function measureOf(measure: ReportMeasure, transaction: ClassifiedTransaction): Money | null {
  const entry = transaction.cashFlow;
  if (entry.kind === "transfer") {
    return null;
  }
  switch (measure) {
    case "expenses":
      return entry.kind === "expense" ? entry.amount : null;
    case "income":
      return entry.kind === "income" ? entry.amount : null;
    case "net":
      return entry.kind === "income" ? entry.amount : negateMoney(entry.amount);
  }
}

function reportGroupOf(
  grouping: CustomReportSpec["groupBy"],
  transaction: ClassifiedTransaction,
  names: GroupNames,
  monthShift: number,
): { key: string; label: string | null } {
  switch (grouping) {
    case "category": {
      const id = transaction.categoryId;
      return id === null
        ? { key: NO_CATEGORY_KEY, label: null }
        : { key: id, label: names.categories.get(id) ?? id };
    }
    case "account":
      return {
        key: transaction.accountId,
        label: names.accounts.get(transaction.accountId) ?? transaction.accountId,
      };
    case "institution": {
      const id = names.institutionByAccount.get(transaction.accountId) ?? "";
      return { key: id, label: names.institutions.get(id) ?? null };
    }
    case "merchant": {
      const name = (transaction.counterparty ?? transaction.description).trim();
      return { key: foldForMatching(name), label: name === "" ? null : name };
    }
    case "month": {
      const month = addMonths(monthOf(transaction.date), monthShift);
      return { key: month, label: month };
    }
  }
}

const labelOrder = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function byLargest(a: MutableRow, b: MutableRow): number {
  return (
    compareBigints(b.current.amount, a.current.amount) ||
    compareBigints(b.previous?.amount ?? 0n, a.previous?.amount ?? 0n) ||
    labelOrder.compare(a.label ?? "", b.label ?? "")
  );
}

function foldSmallGroups(sorted: MutableRow[], comparing: boolean): MutableRow[] {
  if (sorted.length <= REPORT_GROUP_LIMIT) {
    return sorted;
  }
  const kept = sorted.slice(0, REPORT_GROUP_LIMIT - 1);
  const rest = sorted.slice(REPORT_GROUP_LIMIT - 1);
  const currency = rest[0]?.currency ?? "";
  return [
    ...kept,
    {
      currency,
      key: OTHER_ROW_KEY,
      label: null,
      foldedGroups: rest.length,
      current: sumRows(rest, "current", currency),
      previous: comparing ? sumRows(rest, "previous", currency) : null,
      transactionCount: rest.reduce((count, row) => count + row.transactionCount, 0),
    },
  ];
}

function withEveryMonth(
  rows: MutableRow[],
  filter: TransactionFilter,
  comparing: boolean,
): MutableRow[] {
  const currencies = [...new Set(rows.map((row) => row.currency))].toSorted();
  return currencies.flatMap((currency) => {
    const byMonth = new Map(
      rows.filter((row) => row.currency === currency).map((row) => [row.key, row]),
    );
    const seen = [...byMonth.keys()].toSorted();
    const first = filter.from === undefined ? seen[0] : monthOf(filter.from);
    const last = filter.to === undefined ? seen.at(-1) : monthOf(filter.to);
    if (first === undefined || last === undefined) {
      return [];
    }
    const months = [...new Set([...monthsIn(monthRangeSpan(first, last)), ...seen])].toSorted();
    return months.map(
      (month) =>
        byMonth.get(month) ?? {
          currency,
          key: month,
          label: month,
          current: zeroMoney(currency),
          previous: comparing ? zeroMoney(currency) : null,
          transactionCount: 0,
        },
    );
  });
}

function monthRangeSpan(first: string, last: string): ClosedDateRange {
  return first <= last
    ? { from: monthRange(first).from, to: monthRange(last).to }
    : { from: monthRange(last).from, to: monthRange(first).to };
}

function rowFilter(spec: CustomReportSpec, row: MutableRow, names: GroupNames): TransactionFilter {
  const { filter } = spec;
  const measureKinds: TransactionKind[] =
    spec.measure === "expenses"
      ? ["expense"]
      : spec.measure === "income"
        ? ["income"]
        : ["income", "expense"];
  const kinds = measureKinds.filter((kind) => filter.kinds?.includes(kind) ?? true);

  switch (spec.groupBy) {
    case "category":
      return updateFilter(filter, {
        kinds,
        categoryIds: [row.key === NO_CATEGORY_KEY ? null : row.key],
      });
    case "account":
      return updateFilter(filter, { kinds, accountIds: [row.key], institutionIds: undefined });
    case "institution":
      return updateFilter(filter, { kinds, ...institutionSources(filter, row.key, names) });
    case "merchant":
      return updateFilter(filter, { kinds, search: row.label ?? undefined });
    case "month": {
      const month = monthRange(row.key);
      return updateFilter(filter, {
        kinds,
        from: filter.from !== undefined && filter.from > month.from ? filter.from : month.from,
        to: filter.to !== undefined && filter.to < month.to ? filter.to : month.to,
      });
    }
  }
}

function institutionSources(
  filter: TransactionFilter,
  institutionId: string,
  names: GroupNames,
): Pick<TransactionFilter, "accountIds" | "institutionIds"> {
  const filtersSources = filter.accountIds !== undefined || filter.institutionIds !== undefined;
  if (!filtersSources || (filter.institutionIds?.includes(institutionId) ?? false)) {
    return { institutionIds: [institutionId], accountIds: undefined };
  }
  return {
    institutionIds: undefined,
    accountIds: (filter.accountIds ?? []).filter(
      (accountId) => names.institutionByAccount.get(accountId) === institutionId,
    ),
  };
}

function sumRows(
  rows: readonly MutableRow[],
  field: "current" | "previous",
  currency: string,
): Money {
  return rows.reduce(
    (total, row) => addMoney(total, row[field] ?? zeroMoney(currency)),
    zeroMoney(currency),
  );
}

function monthDistance(from: string, to: string): number {
  return monthIndex(to) - monthIndex(from);
}

function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));
}

export type BalancePoint = { month: string; balance: Money };

export type AccountBalanceHistory = {
  accountId: string;
  name: string;
  currency: string;
  points: BalancePoint[];
};

export type BalanceHistory = {
  months: string[];
  accounts: AccountBalanceHistory[];
  netPosition: { currency: string; points: BalancePoint[] }[];
};

export function balanceHistory(
  accounts: readonly Pick<Account, "id" | "name" | "balance">[],
  transactions: readonly Pick<Transaction, "accountId" | "amount" | "date">[],
  months: readonly string[],
): BalanceHistory {
  const newestFirst = transactions.toSorted((a, b) => b.date.localeCompare(a.date));
  const lastMonth = months.at(-1);

  const histories = accounts.map((account) => {
    const { currency } = account.balance;
    const own = newestFirst.filter(
      (transaction) =>
        transaction.accountId === account.id && transaction.amount.currency === currency,
    );
    const oldest = own.at(-1);
    const firstMonth = oldest === undefined ? lastMonth : monthOf(oldest.date);

    const points: BalancePoint[] = [];
    let balance = account.balance;
    let next = 0;
    for (const month of months.toReversed()) {
      const monthEnd = monthRange(month).to;
      for (; next < own.length && (own[next]?.date ?? "") > monthEnd; next += 1) {
        balance = subtractMoney(balance, own[next]?.amount ?? zeroMoney(currency));
      }
      if (firstMonth !== undefined && month >= firstMonth) {
        points.push({ month, balance });
      }
    }
    return { accountId: account.id, name: account.name, currency, points: points.toReversed() };
  });

  const currencies = [...new Set(histories.map((history) => history.currency))].toSorted();
  return {
    months: [...months],
    accounts: histories,
    netPosition: currencies.map((currency) => {
      const ofCurrency = histories.filter((history) => history.currency === currency);
      const byMonth = ofCurrency.map(
        (history) => new Map(history.points.map((point) => [point.month, point.balance])),
      );
      return {
        currency,
        points: months.flatMap((month) => {
          const balances = byMonth.map((points) => points.get(month));
          return balances.every((balance): balance is Money => balance !== undefined)
            ? [{ month, balance: sumMoney(balances, currency) }]
            : [];
        }),
      };
    }),
  };
}

export function relativeChange(current: Money, previous: Money): number | null {
  if (previous.amount === 0n) {
    return null;
  }
  const size = previous.amount < 0n ? -previous.amount : previous.amount;
  return Number(current.amount - previous.amount) / Number(size);
}

const REPORT_PARAMS = { measure: "measure", groupBy: "group", compareWith: "compare" } as const;

export type ReportParam = (typeof REPORT_PARAMS)[keyof typeof REPORT_PARAMS];

export function customReportToSearchParams(spec: CustomReportSpec): URLSearchParams {
  const params = filterToSearchParams(spec.filter);
  if (spec.measure !== DEFAULT_REPORT_SPEC.measure) {
    params.set(REPORT_PARAMS.measure, spec.measure);
  }
  if (spec.groupBy !== DEFAULT_REPORT_SPEC.groupBy) {
    params.set(REPORT_PARAMS.groupBy, spec.groupBy);
  }
  if (spec.compareWith !== undefined) {
    params.set(REPORT_PARAMS.compareWith, spec.compareWith);
  }
  return params;
}

export function customReportFromSearchParams(params: URLSearchParams): {
  spec: CustomReportSpec;
  ignored: (FilterParam | ReportParam)[];
} {
  const { filter, ignored } = filterFromSearchParams(params);
  const unread: ReportParam[] = [];
  const pick = <T extends string>(name: ReportParam, allowed: readonly T[]): T | undefined => {
    const value = params.get(name)?.trim();
    if (value === undefined || value === "") {
      return undefined;
    }
    const match = allowed.find((candidate) => candidate === value);
    if (match === undefined) {
      unread.push(name);
    }
    return match;
  };

  const measure = pick(REPORT_PARAMS.measure, REPORT_MEASURES) ?? DEFAULT_REPORT_SPEC.measure;
  const groupBy = pick(REPORT_PARAMS.groupBy, REPORT_GROUPINGS) ?? DEFAULT_REPORT_SPEC.groupBy;
  let compareWith = pick(REPORT_PARAMS.compareWith, REPORT_COMPARISONS);
  if (
    compareWith !== undefined &&
    (filter.from === undefined || filter.to === undefined || filter.from > filter.to)
  ) {
    unread.push(REPORT_PARAMS.compareWith);
    compareWith = undefined;
  }

  return {
    spec: { filter, measure, groupBy, ...(compareWith === undefined ? {} : { compareWith }) },
    ignored: [...ignored, ...unread],
  };
}

export function withReportFilter(
  spec: CustomReportSpec,
  filter: TransactionFilter,
): CustomReportSpec {
  const { compareWith, ...rest } = spec;
  const canCompare =
    filter.from !== undefined && filter.to !== undefined && filter.from <= filter.to;
  return compareWith !== undefined && canCompare
    ? { ...rest, filter, compareWith }
    : { ...rest, filter };
}

export const customReportUrlCodec = {
  read: (params: URLSearchParams): CustomReportSpec => customReportFromSearchParams(params).spec,
  write: customReportToSearchParams,
};

export function compareBigints(a: bigint, b: bigint): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export const RECURRENCE_CADENCES = [
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "yearly",
] as const;

export type RecurrenceCadence = (typeof RECURRENCE_CADENCES)[number];

const CADENCE_RULES: Record<
  RecurrenceCadence,
  {
    minDays: number;
    maxDays: number;
    step: { days: number } | { months: number };
    perYear: bigint;
    graceDays: number;
  }
> = {
  weekly: { minDays: 5, maxDays: 9, step: { days: 7 }, perYear: 52n, graceDays: 4 },
  biweekly: { minDays: 12, maxDays: 17, step: { days: 14 }, perYear: 26n, graceDays: 6 },
  monthly: { minDays: 26, maxDays: 35, step: { months: 1 }, perYear: 12n, graceDays: 10 },
  quarterly: { minDays: 84, maxDays: 99, step: { months: 3 }, perYear: 4n, graceDays: 20 },
  yearly: { minDays: 350, maxDays: 380, step: { months: 12 }, perYear: 1n, graceDays: 31 },
};

const MIN_CHARGES = 3;
const MIN_YEARLY_CHARGES = 2;

const REGULAR_GAP_SHARE = 0.75;

const STEADY_AMOUNT_SHARE = 0.75;
const AMOUNT_SPREAD = 0.4;

const FIXED_AMOUNT_SPREAD = 0.05;

export type RecurringPayment = {
  key: string;
  merchant: string;
  currency: string;
  cadence: RecurrenceCadence;
  typicalAmount: Money;
  latestAmount: Money;
  fixedAmount: boolean;
  yearlyCost: Money;
  chargeCount: number;
  firstDate: LocalDate;
  latestDate: LocalDate;
  nextDate: LocalDate;
  active: boolean;
  categoryId: string | null;
  accountId: string;
  filter: TransactionFilter;
};

export type RecurringPaymentTotal = {
  currency: string;
  activeCount: number;
  yearlyCost: Money;
  monthlyCost: Money;
};

export type RecurringPaymentsReport = {
  payments: RecurringPayment[];
  totals: RecurringPaymentTotal[];
};

export function recurringPayments(
  transactions: readonly ClassifiedTransaction[],
  today: LocalDate,
): RecurringPaymentsReport {
  const groups = new Map<string, ClassifiedTransaction[]>();
  for (const transaction of transactions) {
    if (transaction.cashFlow.kind !== "expense" || transaction.amount.amount >= 0n) continue;
    const merchant = merchantKey(merchantName(transaction));
    if (merchant === "") continue;
    const key = `${transaction.amount.currency}\u0000${merchant}`;
    groups.set(key, [...(groups.get(key) ?? []), transaction]);
  }

  const payments: RecurringPayment[] = [];
  for (const [key, charges] of groups) {
    const sorted = charges.toSorted((a, b) => a.date.localeCompare(b.date));
    const whole = recurringPayment(key, sorted, today, false);
    if (whole !== null) {
      payments.push(whole);
      continue;
    }
    const byAmount = new Map<bigint, ClassifiedTransaction[]>();
    for (const charge of sorted) {
      byAmount.set(charge.amount.amount, [...(byAmount.get(charge.amount.amount) ?? []), charge]);
    }
    if (byAmount.size === 1) continue;
    for (const [amount, ofAmount] of byAmount) {
      const payment = recurringPayment(`${key}\u0000${amount}`, ofAmount, today, true);
      if (payment !== null) payments.push(payment);
    }
  }

  payments.sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      a.currency.localeCompare(b.currency) ||
      compareBigints(b.yearlyCost.amount, a.yearlyCost.amount) ||
      labelOrder.compare(a.merchant, b.merchant),
  );

  const currencies = [...new Set(payments.map((payment) => payment.currency))].toSorted();
  return {
    payments,
    totals: currencies.map((currency) => {
      const active = payments.filter((payment) => payment.active && payment.currency === currency);
      const yearlyCost = sumMoney(
        active.map((payment) => payment.yearlyCost),
        currency,
      );
      return {
        currency,
        activeCount: active.length,
        yearlyCost,
        monthlyCost: { amount: roundedDivision(yearlyCost.amount, 12n), currency },
      };
    }),
  };
}

function recurringPayment(
  key: string,
  charges: readonly ClassifiedTransaction[],
  today: LocalDate,
  splitByAmount: boolean,
): RecurringPayment | null {
  const first = charges[0];
  const latest = charges.at(-1);
  if (first === undefined || latest === undefined || charges.length < MIN_YEARLY_CHARGES) {
    return null;
  }

  const gaps = charges.slice(1).map((charge, index) => {
    const previous = charges[index] ?? charge;
    return daysBetween(previous.date, charge.date);
  });
  const cadence = cadenceOf(median(gaps));
  if (cadence === null) return null;
  const rule = CADENCE_RULES[cadence];
  const regularGaps = gaps.filter((gap) => gap >= rule.minDays && gap <= rule.maxDays).length;
  if (regularGaps < gaps.length * REGULAR_GAP_SHARE) return null;

  const currency = latest.amount.currency;
  const amounts = charges.map((charge) => -charge.amount.amount);
  const typical = medianBigint(amounts);
  const steady = amounts.filter((amount) => isNear(amount, typical, AMOUNT_SPREAD)).length;
  if (steady < amounts.length * STEADY_AMOUNT_SHARE) return null;
  const fixedAmount = amounts.every((amount) => isNear(amount, typical, FIXED_AMOUNT_SPREAD));
  if (charges.length < (cadence === "yearly" && fixedAmount ? MIN_YEARLY_CHARGES : MIN_CHARGES)) {
    return null;
  }

  const nextDate = stepDate(latest.date, rule.step);
  const merchant = merchantName(latest);
  const search = merchantSearch(merchant);
  const filter: TransactionFilter = {
    from: first.date,
    kinds: ["expense"],
    ...(search === "" ? {} : { search }),
    ...(splitByAmount
      ? {
          minAmount: toDecimalString(negateMoney(latest.amount)),
          maxAmount: toDecimalString(negateMoney(latest.amount)),
        }
      : {}),
  };

  return {
    key,
    merchant,
    currency,
    cadence,
    typicalAmount: { amount: typical, currency },
    latestAmount: negateMoney(latest.amount),
    fixedAmount,
    yearlyCost: { amount: typical * rule.perYear, currency },
    chargeCount: charges.length,
    firstDate: first.date,
    latestDate: latest.date,
    nextDate,
    active: today <= addDays(nextDate, rule.graceDays),
    categoryId: latest.categoryId,
    accountId: latest.accountId,
    filter,
  };
}

export function merchantName(
  transaction: Pick<Transaction, "counterparty" | "description">,
): string {
  return (transaction.counterparty ?? transaction.description).trim();
}

export function merchantKey(name: string): string {
  return foldForMatching(name)
    .split(" ")
    .filter((word) => !/\d/.test(word))
    .join(" ");
}

export function merchantSearch(name: string): string {
  const runs = foldForMatching(name)
    .split(/\s*\S*\d\S*\s*/)
    .map((run) => run.trim());
  return runs.reduce((longest, run) => (run.length > longest.length ? run : longest), "");
}

function cadenceOf(gap: number): RecurrenceCadence | null {
  return (
    RECURRENCE_CADENCES.find(
      (cadence) => gap >= CADENCE_RULES[cadence].minDays && gap <= CADENCE_RULES[cadence].maxDays,
    ) ?? null
  );
}

function stepDate(date: LocalDate, step: { days: number } | { months: number }): LocalDate {
  if ("days" in step) return addDays(date, step.days);
  const { to } = monthRange(addMonths(monthOf(date), step.months));
  const day = date.slice(8);
  return day > to.slice(8) ? to : `${to.slice(0, 8)}${day}`;
}

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function medianBigint(values: readonly bigint[]): bigint {
  const sorted = values.toSorted(compareBigints);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0n)
    : roundedDivision((sorted[middle - 1] ?? 0n) + (sorted[middle] ?? 0n), 2n);
}

function isNear(amount: bigint, typical: bigint, spread: number): boolean {
  const difference = amount > typical ? amount - typical : typical - amount;
  return Number(difference) <= Number(typical) * spread;
}

function roundedDivision(value: bigint, divisor: bigint): bigint {
  return (value + divisor / 2n) / divisor;
}

export type DailyNetPosition = {
  currency: string;
  start: LocalDate;
  points: { date: LocalDate; balance: Money }[];
};

export function dailyNetPosition(
  accounts: readonly Pick<Account, "id" | "balance">[],
  transactions: readonly Pick<Transaction, "accountId" | "amount" | "date">[],
  today: LocalDate,
  limit = 366,
): DailyNetPosition[] {
  const currencyOf = new Map(accounts.map((account) => [account.id, account.balance.currency]));
  const own = transactions.filter(
    (transaction) =>
      transaction.date <= today &&
      currencyOf.get(transaction.accountId) === transaction.amount.currency,
  );
  const currencies = [...new Set(accounts.map((account) => account.balance.currency))].toSorted();
  return currencies.flatMap((currency) => {
    const ofCurrency = accounts.filter((account) => account.balance.currency === currency);
    const ids = new Set(ofCurrency.map((account) => account.id));
    const moves = own.filter((transaction) => ids.has(transaction.accountId));
    const earliest = addDays(today, -limit);
    const first = moves.reduce<LocalDate>((a, b) => (b.date < a ? b.date : a), today);
    const start = first < earliest ? earliest : first;

    const byDate = new Map<LocalDate, bigint>();
    for (const move of moves) {
      byDate.set(move.date, (byDate.get(move.date) ?? 0n) + move.amount.amount);
    }
    let balance = ofCurrency.reduce((sum, account) => sum + account.balance.amount, 0n);
    const points: DailyNetPosition["points"] = [];
    for (let date = today; date >= start; date = addDays(date, -1)) {
      points.push({ date, balance: { amount: balance, currency } });
      balance -= byDate.get(date) ?? 0n;
    }
    return [{ currency, start, points: points.toReversed() }];
  });
}

function isCharge(transaction: ClassifiedTransaction): boolean {
  return transaction.cashFlow.kind === "expense" && transaction.amount.amount < 0n;
}

export type UsualPayment = {
  merchant: string;
  lastDate: LocalDate;
  lastAmount: Money;
  categoryId: string | null;
  filter: TransactionFilter;
};

export function usuallyByNow(
  transactions: readonly ClassifiedTransaction[],
  today: LocalDate,
  limit = 5,
): UsualPayment[] {
  const lastMonth = monthRange(addMonths(monthOf(today), -1));
  const sameDay = `${lastMonth.from.slice(0, 8)}${today.slice(8)}`;
  const lastTo = sameDay > lastMonth.to ? lastMonth.to : sameDay;
  const thisFrom = `${monthOf(today)}-01`;

  const seenThisMonth = new Set(
    transactions
      .filter((t) => isCharge(t) && t.date >= thisFrom && t.date <= today)
      .map((t) => `${t.amount.currency}\u0000${merchantKey(merchantName(t))}`),
  );

  const latestByMerchant = new Map<string, ClassifiedTransaction>();
  for (const transaction of transactions) {
    if (!isCharge(transaction) || transaction.date < lastMonth.from || transaction.date > lastTo) {
      continue;
    }
    const merchant = merchantKey(merchantName(transaction));
    if (merchant === "") continue;
    const key = `${transaction.amount.currency}\u0000${merchant}`;
    if (seenThisMonth.has(key)) continue;
    const kept = latestByMerchant.get(key);
    if (kept === undefined || kept.date < transaction.date) latestByMerchant.set(key, transaction);
  }

  return [...latestByMerchant.values()]
    .toSorted(
      (a, b) =>
        a.amount.currency.localeCompare(b.amount.currency) ||
        compareBigints(a.amount.amount, b.amount.amount) ||
        labelOrder.compare(merchantName(a), merchantName(b)),
    )
    .slice(0, limit)
    .map((transaction) => {
      const search = merchantSearch(merchantName(transaction));
      return {
        merchant: merchantName(transaction),
        lastDate: transaction.date,
        lastAmount: negateMoney(transaction.amount),
        categoryId: transaction.categoryId,
        filter: {
          from: transaction.date,
          to: transaction.date,
          kinds: ["expense"],
          ...(search === "" ? {} : { search }),
        },
      };
    });
}

export type MonthSpending = {
  currency: string;
  current: Money[];
  previous: Money[];
};

export function monthSpendingByDay(
  transactions: readonly ClassifiedTransaction[],
  today: LocalDate,
): MonthSpending[] {
  const month = monthOf(today);
  const lastMonth = monthRange(addMonths(month, -1));
  const currentDays = Number(today.slice(8));
  const previousDays = Number(lastMonth.to.slice(8));
  const daily = new Map<string, { current: bigint[]; previous: bigint[] }>();
  for (const transaction of transactions) {
    if (transaction.cashFlow.kind !== "expense") continue;
    const { amount } = transaction.cashFlow;
    const inThisMonth = transaction.date.startsWith(month) && transaction.date <= today;
    const inLastMonth = transaction.date >= lastMonth.from && transaction.date <= lastMonth.to;
    if (!inThisMonth && !inLastMonth) continue;
    let sums = daily.get(amount.currency);
    if (sums === undefined) {
      sums = {
        current: Array.from({ length: currentDays }, () => 0n),
        previous: Array.from({ length: previousDays }, () => 0n),
      };
      daily.set(amount.currency, sums);
    }
    const days = inThisMonth ? sums.current : sums.previous;
    const index = Number(transaction.date.slice(8)) - 1;
    days[index] = (days[index] ?? 0n) + amount.amount;
  }
  return [...daily.entries()]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([currency, sums]) => ({
      currency,
      current: runningTotals(sums.current, currency),
      previous: runningTotals(sums.previous, currency),
    }));
}

function runningTotals(days: readonly bigint[], currency: string): Money[] {
  let total = 0n;
  return days.map((amount) => {
    total += amount;
    return { amount: total, currency };
  });
}
