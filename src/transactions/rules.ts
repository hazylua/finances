import type { CategoryKind } from "../categories";
import { compareMagnitude, negateMoney, type Money } from "../shared/money";
import { foldForMatching } from "../shared/text";
import {
  transactionFilterSchema,
  type ImportedTransaction,
  type Transaction,
  type TransactionFilter,
  type TransactionSort,
} from "./types";

export type CashFlowContext = {
  categoryKinds: ReadonlyMap<string, CategoryKind>;
  transferTransactionIds: ReadonlySet<string>;
};

export type CashFlowEntry =
  | { kind: "transfer" }
  | { kind: "income"; amount: Money }
  | { kind: "expense"; amount: Money };

export function toCashFlowEntry(transaction: Transaction, context: CashFlowContext): CashFlowEntry {
  if (context.transferTransactionIds.has(transaction.id)) {
    return { kind: "transfer" };
  }

  const categoryKind =
    transaction.categoryId === null ? undefined : context.categoryKinds.get(transaction.categoryId);
  const kind = categoryKind ?? (transaction.amount.amount < 0n ? "expense" : "income");

  if (kind === "income") {
    return { kind, amount: transaction.amount };
  }
  return { kind, amount: negateMoney(transaction.amount) };
}

export type ClassifiedTransaction = Transaction & { cashFlow: CashFlowEntry };

export function classifyTransactions(
  transactions: readonly Transaction[],
  context: CashFlowContext,
): ClassifiedTransaction[] {
  return transactions.map((transaction) => ({
    ...transaction,
    cashFlow: toCashFlowEntry(transaction, context),
  }));
}

export function transactionPredicate(
  filter: TransactionFilter,
  institutionByAccount: ReadonlyMap<string, string>,
): (transaction: ClassifiedTransaction) => boolean {
  const search = filter.search === undefined ? undefined : foldForMatching(filter.search);
  const filtersSources = filter.accountIds !== undefined || filter.institutionIds !== undefined;

  return (transaction) => {
    const institutionId = institutionByAccount.get(transaction.accountId);
    const fromSource =
      !filtersSources ||
      (filter.accountIds?.includes(transaction.accountId) ?? false) ||
      (institutionId !== undefined && (filter.institutionIds?.includes(institutionId) ?? false));
    return (
      fromSource &&
      (filter.from === undefined || transaction.date >= filter.from) &&
      (filter.to === undefined || transaction.date <= filter.to) &&
      isListed(filter.categoryIds, transaction.categoryId) &&
      isListed(filter.kinds, transaction.cashFlow.kind) &&
      (search === undefined ||
        foldForMatching(transaction.description).includes(search) ||
        foldForMatching(transaction.counterparty ?? "").includes(search)) &&
      (filter.minAmount === undefined ||
        compareMagnitude(transaction.amount, filter.minAmount) >= 0) &&
      (filter.maxAmount === undefined ||
        compareMagnitude(transaction.amount, filter.maxAmount) <= 0)
    );
  };
}

function isListed<T>(allowed: readonly T[] | undefined, value: T): boolean {
  return allowed === undefined || allowed.includes(value);
}

const FILTER_PARAMS = [
  ["from", "from"],
  ["to", "to"],
  ["accountIds", "account"],
  ["institutionIds", "institution"],
  ["categoryIds", "category"],
  ["kinds", "kind"],
  ["search", "q"],
  ["minAmount", "min"],
  ["maxAmount", "max"],
] as const satisfies readonly (readonly [keyof TransactionFilter, string])[];

export type FilterParam = (typeof FILTER_PARAMS)[number][1];

const LIST_FIELDS: ReadonlySet<keyof TransactionFilter> = new Set([
  "accountIds",
  "institutionIds",
  "categoryIds",
  "kinds",
]);

export const NO_CATEGORY_PARAM = "none";

export function filterToSearchParams(filter: TransactionFilter): URLSearchParams {
  const params = new URLSearchParams();
  for (const [field, name] of FILTER_PARAMS) {
    const value = filter[field];
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(name, item ?? NO_CATEGORY_PARAM);
      }
    } else if (value !== undefined) {
      params.set(name, value);
    }
  }
  return params;
}

export function filterFromSearchParams(params: URLSearchParams): {
  filter: TransactionFilter;
  ignored: FilterParam[];
} {
  const candidate: Partial<Record<keyof TransactionFilter, unknown>> = {};
  for (const [field, name] of FILTER_PARAMS) {
    const values = params.getAll(name).filter((value) => value.trim() !== "");
    if (values.length === 0) {
      continue;
    }
    if (field === "categoryIds") {
      candidate[field] = values.map((value) => (value === NO_CATEGORY_PARAM ? null : value));
    } else {
      candidate[field] = LIST_FIELDS.has(field) ? values : values[0];
    }
  }

  const parsed = transactionFilterSchema.safeParse(candidate);
  if (parsed.success) {
    return { filter: parsed.data, ignored: [] };
  }
  const invalid = new Set(parsed.error.issues.map((issue) => issue.path[0]));
  return {
    filter: transactionFilterSchema.parse(
      Object.fromEntries(Object.entries(candidate).filter(([field]) => !invalid.has(field))),
    ),
    ignored: FILTER_PARAMS.filter(([field]) => invalid.has(field)).map(([, name]) => name),
  };
}

export const filterUrlCodec = {
  read: (params: URLSearchParams): TransactionFilter => filterFromSearchParams(params).filter,
  write: filterToSearchParams,
};

export function updateFilter(
  filter: TransactionFilter,
  changes: { [K in keyof TransactionFilter]?: TransactionFilter[K] | undefined },
): TransactionFilter {
  return transactionFilterSchema.parse(
    Object.fromEntries(
      Object.entries({ ...filter, ...changes }).filter(
        ([, value]) =>
          value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0),
      ),
    ),
  );
}

export function dedupeByExternalId(
  transactions: readonly ImportedTransaction[],
): ImportedTransaction[] {
  return [
    ...new Map(transactions.map((transaction) => [transaction.externalId, transaction])).values(),
  ];
}

export type Page<T> = { rows: T[]; total: number; pageIndex: number };

export function pageOf<T>(rows: readonly T[], pageIndex: number, pageSize: number): Page<T> {
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const index = Math.min(pageIndex, lastPage);
  return {
    rows: rows.slice(index * pageSize, (index + 1) * pageSize),
    total: rows.length,
    pageIndex: index,
  };
}

const textOrder = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

export function sortTransactions(
  rows: readonly ClassifiedTransaction[],
  sort: TransactionSort,
  accountNames: ReadonlyMap<string, string>,
): ClassifiedTransaction[] {
  const compare = (a: ClassifiedTransaction, b: ClassifiedTransaction): number => {
    switch (sort.column) {
      case "date":
        return a.date.localeCompare(b.date);
      case "description":
        return textOrder.compare(a.description, b.description);
      case "account":
        return textOrder.compare(
          accountNames.get(a.accountId) ?? "",
          accountNames.get(b.accountId) ?? "",
        );
      case "kind":
        return a.cashFlow.kind.localeCompare(b.cashFlow.kind);
      case "status":
        return a.status.localeCompare(b.status);
      case "amount":
        return a.amount.amount < b.amount.amount ? -1 : a.amount.amount > b.amount.amount ? 1 : 0;
    }
  };
  const direction = sort.direction === "asc" ? 1 : -1;
  return rows.toSorted((a, b) => direction * compare(a, b));
}

export function isRefundCandidate(transaction: ClassifiedTransaction): boolean {
  return (
    transaction.cashFlow.kind === "income" &&
    transaction.amount.amount > 0n &&
    transaction.categoryId === null
  );
}

const REFUND_WORDS = new Set([
  "estorno",
  "reembolso",
  "devolucao",
  "refund",
  "cancelamento",
  "credito",
]);

export const REFUND_WINDOW_DAYS = 120;

function refundKey(transaction: Pick<Transaction, "counterparty" | "description">): string {
  return foldForMatching(transaction.counterparty ?? transaction.description)
    .split(" ")
    .filter((word) => word !== "" && !/\d/.test(word) && !REFUND_WORDS.has(word))
    .join(" ");
}

export function findRefundedPurchase<T extends Transaction>(
  refund: Transaction,
  candidates: readonly T[],
  categoryKinds: ReadonlyMap<string, CategoryKind>,
): T | undefined {
  if (refund.amount.amount <= 0n) return undefined;
  const earliest = new Date(Date.parse(refund.date) - REFUND_WINDOW_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const purchases = candidates
    .filter(
      (candidate) =>
        candidate.id !== refund.id &&
        candidate.amount.currency === refund.amount.currency &&
        candidate.amount.amount < 0n &&
        candidate.date <= refund.date &&
        candidate.date >= earliest &&
        candidate.categoryId !== null &&
        categoryKinds.get(candidate.categoryId) === "expense",
    )
    .toSorted((a, b) => b.date.localeCompare(a.date));
  const key = refundKey(refund);
  const inside =
    key === ""
      ? []
      : purchases.filter((purchase) => {
          const name = refundKey(purchase);
          return name !== "" && ` ${key} `.includes(` ${name} `);
        });
  const longestInside = inside.reduce<T | undefined>(
    (best, purchase) =>
      best === undefined || refundKey(purchase).length > refundKey(best).length ? purchase : best,
    undefined,
  );
  return (
    (key === "" ? undefined : purchases.find((purchase) => refundKey(purchase) === key)) ??
    longestInside ??
    purchases.find(
      (purchase) =>
        purchase.accountId === refund.accountId && purchase.amount.amount === -refund.amount.amount,
    )
  );
}
