import { listAccountOverviews, type AccountOverview } from "../accounts";
import { listCategories, type Category } from "../categories";
import type { Executor } from "../shared/database";
import { addMonths, monthOf, previousPeriod, type LocalDate } from "../shared/dates";
import type { Result } from "../shared/result";
import {
  classifyTransactions,
  listProviderTransferIds,
  listTransactions,
  pageOf,
  sortTransactions,
  transactionPredicate,
  type ClassifiedTransaction,
  type Page,
  type TransactionFilter,
  type TransactionPageRequest,
} from "../transactions";
import { detectTransfers, listTransferCorrections } from "../transfers";
import {
  balanceHistory,
  cashFlowReport,
  cashFlowTotals,
  comparedPeriods,
  customReport,
  customReportToSearchParams,
  dailyNetPosition,
  monthlyCashFlow,
  monthSpendingByDay,
  recurringPayments,
  usuallyByNow,
  type BalanceHistory,
  type DailyNetPosition,
  type CashFlowReport,
  type CashFlowTotals,
  type CustomReport,
  type GroupNames,
  type MonthlyCashFlow,
  type RecurringPaymentsReport,
  type MonthSpending,
  type UsualPayment,
} from "./rules";
import { insertSavedReport } from "./store";
import {
  merchantSpending,
  spendingTrends,
  type MerchantSpending,
  type SpendingTrend,
} from "./trends";
import type { CustomReportSpec, SavedReport, SaveReportInput } from "./types";

export async function listClassifiedTransactions(
  db: Executor,
  filter: TransactionFilter,
): Promise<ClassifiedTransaction[]> {
  return (await loadReportInputs(db, filter)).transactions;
}

export async function listTransactionPage(
  db: Executor,
  request: TransactionPageRequest,
): Promise<Page<ClassifiedTransaction>> {
  const { transactions, accounts } = await loadReportInputs(db, request.filter);
  const sorted = request.sort
    ? sortTransactions(
        transactions,
        request.sort,
        new Map(accounts.map((account) => [account.id, account.name])),
      )
    : transactions;
  return pageOf(sorted, request.pageIndex, request.pageSize);
}

export async function buildMonthlyCashFlow(
  db: Executor,
  filter: TransactionFilter,
): Promise<MonthlyCashFlow[]> {
  return monthlyCashFlow((await loadReportInputs(db, filter)).transactions);
}

export async function buildCashFlowReport(
  db: Executor,
  filter: TransactionFilter,
): Promise<CashFlowReport> {
  const inputs = await loadClassifiedTransactions(db);
  const matches = transactionPredicate(
    filter,
    new Map(inputs.accounts.map((account) => [account.id, account.institution.id])),
  );
  const report = cashFlowReport(inputs.transactions.filter(matches), inputs.categories);
  const historyStart = inputs.transactions.reduce<LocalDate | undefined>(
    (first, transaction) =>
      first === undefined || transaction.date < first ? transaction.date : first,
    undefined,
  );
  return historyStart === undefined ? report : { ...report, historyStart };
}

export async function buildCustomReport(
  db: Executor,
  spec: CustomReportSpec,
): Promise<CustomReport> {
  return customReportFrom(await loadClassifiedTransactions(db), spec);
}

export async function buildBalanceHistory(
  db: Executor,
  today: LocalDate,
  monthCount = 12,
): Promise<BalanceHistory> {
  const { transactions, accounts } = await loadClassifiedTransactions(db);
  const first = transactions.reduce<string | null>((earliest, transaction) => {
    const month = monthOf(transaction.date);
    return earliest === null || month < earliest ? month : earliest;
  }, null);
  const months = lastMonths(today, monthCount);
  const fromHistory = months.filter((month) => first !== null && month >= first);
  return balanceHistory(
    accounts,
    transactions,
    fromHistory.length >= 2 ? fromHistory : months.slice(-2),
  );
}

export async function buildSpendingTrends(
  db: Executor,
  today: LocalDate,
  monthCount: number,
): Promise<SpendingTrend[]> {
  const { transactions, categories } = await loadClassifiedTransactions(db);
  return spendingTrends(transactions, categories, lastMonths(today, monthCount), today);
}

export async function buildMerchantSpending(
  db: Executor,
  today: LocalDate,
  monthCount: number,
): Promise<MerchantSpending[]> {
  const from = `${addMonths(monthOf(today), 1 - monthCount)}-01` as LocalDate;
  const { transactions } = await loadReportInputs(db, { from, to: today });
  return merchantSpending(transactions);
}

export async function buildRecurringPayments(
  db: Executor,
  today: LocalDate,
): Promise<RecurringPaymentsReport> {
  return recurringPayments((await loadClassifiedTransactions(db)).transactions, today);
}

export type Overview = {
  accounts: AccountOverview[];
  thisMonth: CashFlowTotals[];
  lastMonthToDate: CashFlowTotals[];
  netPositionDaily: DailyNetPosition[];
  usuallyByNow: UsualPayment[];
  uncategorizedCount: number;
  categories: Category[];
  spending: CustomReport;
  spendingByDay: MonthSpending[];
};

export type SidebarFacts = {
  uncategorizedCount: number;
  newestDate: LocalDate | undefined;
};

export async function buildSidebarFacts(db: Executor): Promise<SidebarFacts> {
  const { transactions } = await loadClassifiedTransactions(db);
  let newestDate: LocalDate | undefined;
  for (const transaction of transactions) {
    if (newestDate === undefined || transaction.date > newestDate) newestDate = transaction.date;
  }
  return { uncategorizedCount: countUncategorized(transactions), newestDate };
}

function countUncategorized(transactions: readonly ClassifiedTransaction[]): number {
  return transactions.filter(
    (transaction) => transaction.cashFlow.kind !== "transfer" && transaction.categoryId === null,
  ).length;
}

export async function buildOverview(db: Executor, today: LocalDate): Promise<Overview> {
  const inputs = await loadClassifiedTransactions(db);
  const thisMonth = { from: `${monthOf(today)}-01`, to: today };
  const lastMonthToDate = previousPeriod(thisMonth);
  const institutionByAccount = new Map(
    inputs.accounts.map((account) => [account.id, account.institution.id]),
  );
  return {
    accounts: inputs.accounts,
    thisMonth: cashFlowTotals(
      inputs.transactions.filter(transactionPredicate(thisMonth, institutionByAccount)),
    ),
    lastMonthToDate: cashFlowTotals(
      inputs.transactions.filter(transactionPredicate(lastMonthToDate, institutionByAccount)),
    ),
    netPositionDaily: dailyNetPosition(inputs.accounts, inputs.transactions, today),
    usuallyByNow: usuallyByNow(inputs.transactions, today),
    uncategorizedCount: countUncategorized(inputs.transactions),
    categories: inputs.categories,
    spending: customReportFrom(inputs, {
      filter: thisMonth,
      measure: "expenses",
      groupBy: "category",
      compareWith: "previous-period",
    }),
    spendingByDay: monthSpendingByDay(inputs.transactions, today),
  };
}

function customReportFrom(inputs: ClassifiedInputs, spec: CustomReportSpec): CustomReport {
  const { transactions, categories, accounts } = inputs;
  const names: GroupNames = {
    categories: new Map(categories.map((category) => [category.id, category.name])),
    accounts: new Map(accounts.map((account) => [account.id, account.name])),
    institutions: new Map(
      accounts.map((account) => [account.institution.id, account.institution.name]),
    ),
    institutionByAccount: new Map(accounts.map((account) => [account.id, account.institution.id])),
  };
  const periods = comparedPeriods(spec);
  const current = transactions.filter(
    transactionPredicate(spec.filter, names.institutionByAccount),
  );
  const previous =
    periods === null
      ? null
      : transactions.filter(
          transactionPredicate({ ...spec.filter, ...periods.previous }, names.institutionByAccount),
        );
  return customReport(spec, current, previous, names);
}

function lastMonths(today: LocalDate, count: number): string[] {
  const last = monthOf(today);
  return Array.from({ length: count }, (_, index) => addMonths(last, index - count + 1));
}

export function saveReport(
  db: Executor,
  input: SaveReportInput,
): Promise<Result<SavedReport, { kind: "name_taken" }>> {
  return insertSavedReport(db, {
    name: input.name,
    query: customReportToSearchParams(input.spec).toString(),
  });
}

type ClassifiedInputs = {
  transactions: ClassifiedTransaction[];
  categories: Category[];
  accounts: AccountOverview[];
};

async function loadReportInputs(
  db: Executor,
  filter: TransactionFilter,
): Promise<ClassifiedInputs> {
  const inputs = await loadClassifiedTransactions(db);
  const matches = transactionPredicate(
    filter,
    new Map(inputs.accounts.map((account) => [account.id, account.institution.id])),
  );
  return { ...inputs, transactions: inputs.transactions.filter(matches) };
}

async function loadClassifiedTransactions(db: Executor): Promise<ClassifiedInputs> {
  const [transactions, categories, corrections, accounts, providerTransfers] = await Promise.all([
    listTransactions(db),
    listCategories(db),
    listTransferCorrections(db),
    listAccountOverviews(db),
    listProviderTransferIds(db),
  ]);
  const marked = new Set(providerTransfers);
  const transferTransactionIds = new Set([
    ...marked,
    ...detectTransfers(
      transactions.filter((transaction) => !marked.has(transaction.id)),
      corrections,
    ).flatMap((pair) => [pair.outflowId, pair.inflowId]),
  ]);
  const classified = classifyTransactions(transactions, {
    categoryKinds: new Map(categories.map((category) => [category.id, category.kind])),
    transferTransactionIds,
  });
  return { transactions: classified, categories, accounts };
}
