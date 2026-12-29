import { describe, expect, test } from "vitest";

import type { CategoryKind } from "../categories";
import {
  classifyTransactions,
  dedupeByExternalId,
  filterFromSearchParams,
  filterToSearchParams,
  findRefundedPurchase,
  isRefundCandidate,
  pageOf,
  sortTransactions,
  toCashFlowEntry,
  transactionPredicate,
  updateFilter,
  type CashFlowContext,
  type ClassifiedTransaction,
} from "./rules";
import type { ImportedTransaction, Transaction } from "./types";

const groceries = "11111111-1111-4111-8111-111111111111";
const salary = "22222222-2222-4222-8222-222222222222";

const context: CashFlowContext = {
  categoryKinds: new Map<string, CategoryKind>([
    [groceries, "expense"],
    [salary, "income"],
  ]),
  transferTransactionIds: new Set(["transfer-leg"]),
};

function transaction(id: string, amount: bigint, categoryId: string | null): Transaction {
  return {
    id,
    accountId: "account",
    externalId: `ext-${id}`,
    amount: { amount, currency: "BRL" },
    date: "2026-11-10",
    postingDate: null,
    description: "",
    counterparty: null,
    status: "posted",
    categoryId,
  };
}

describe("toCashFlowEntry", () => {
  test("counts a purchase in an expense category as a positive expense", () => {
    expect(toCashFlowEntry(transaction("t", -4590n, groceries), context)).toEqual({
      kind: "expense",
      amount: { amount: 4590n, currency: "BRL" },
    });
  });

  test("counts a refund in an expense category as a negative expense, not income", () => {
    expect(toCashFlowEntry(transaction("t", 1500n, groceries), context)).toEqual({
      kind: "expense",
      amount: { amount: -1500n, currency: "BRL" },
    });
  });

  test("counts salary as income", () => {
    expect(toCashFlowEntry(transaction("t", 500_000n, salary), context)).toEqual({
      kind: "income",
      amount: { amount: 500_000n, currency: "BRL" },
    });
  });

  test("counts a reversed salary as negative income", () => {
    expect(toCashFlowEntry(transaction("t", -500_000n, salary), context)).toEqual({
      kind: "income",
      amount: { amount: -500_000n, currency: "BRL" },
    });
  });

  test("excludes transfer legs from income and expenses", () => {
    expect(toCashFlowEntry(transaction("transfer-leg", -200_000n, null), context)).toEqual({
      kind: "transfer",
    });
  });

  test("falls back to the sign for uncategorized transactions", () => {
    expect(toCashFlowEntry(transaction("t", -999n, null), context).kind).toBe("expense");
    expect(toCashFlowEntry(transaction("t", 999n, null), context).kind).toBe("income");
  });

  test("falls back to the sign when the category is unknown", () => {
    const unknown = "33333333-3333-4333-8333-333333333333";

    expect(toCashFlowEntry(transaction("t", -999n, unknown), context).kind).toBe("expense");
  });
});

function imported(externalId: string, description: string): ImportedTransaction {
  return {
    externalId,
    accountExternalId: "account",
    amount: { amount: -1000n, currency: "BRL" },
    date: "2026-11-10",
    postingDate: null,
    description,
    counterparty: null,
    status: "pending",
  };
}

describe("dedupeByExternalId", () => {
  test("keeps the last version of a repeated transaction", () => {
    const batch = [imported("a", "first"), imported("b", "other"), imported("a", "second")];

    expect(dedupeByExternalId(batch).map((t) => [t.externalId, t.description])).toEqual([
      ["a", "second"],
      ["b", "other"],
    ]);
  });

  test("returns an empty list for an empty batch", () => {
    expect(dedupeByExternalId([])).toEqual([]);
  });
});

describe("classifyTransactions", () => {
  test("attaches each transaction's cash flow entry", () => {
    const [leg, purchase] = classifyTransactions(
      [transaction("transfer-leg", -100n, null), transaction("t", -4590n, groceries)],
      context,
    );

    expect(leg?.cashFlow).toEqual({ kind: "transfer" });
    expect(purchase?.cashFlow.kind).toBe("expense");
  });
});

function classified(overrides: Partial<Transaction> = {}): ClassifiedTransaction {
  const [result] = classifyTransactions(
    [
      {
        ...transaction("t", -8_990n, groceries),
        accountId: "modelo-card",
        date: "2026-11-06",
        description: "PADARIA SÃO JOÃO",
        ...overrides,
      },
    ],
    context,
  );
  if (!result) throw new Error("unreachable");
  return result;
}

describe("transactionPredicate", () => {
  const modelo = "33333333-3333-4333-8333-333333333333";
  const exemplo = "44444444-4444-4444-8444-444444444444";
  const institutionByAccount = new Map([
    ["modelo-card", modelo],
    ["exemplo-checking", exemplo],
  ]);

  const matches = (filter: Parameters<typeof transactionPredicate>[0], t = classified()) =>
    transactionPredicate(filter, institutionByAccount)(t);

  test("matches everything when the filter is empty", () => {
    expect(matches({})).toBe(true);
  });

  test("includes both ends of the date range", () => {
    expect(matches({ from: "2026-11-06", to: "2026-11-06" })).toBe(true);
    expect(matches({ from: "2026-11-07" })).toBe(false);
    expect(matches({ to: "2026-11-05" })).toBe(false);
  });

  test("filters by the date of the purchase, not the date it posted", () => {
    const postedLater = classified({ date: "2026-11-30", postingDate: "2026-12-02" });

    expect(matches({ from: "2026-11-01", to: "2026-11-30" }, postedLater)).toBe(true);
    expect(matches({ from: "2026-12-01", to: "2026-12-31" }, postedLater)).toBe(false);
  });

  test("keeps the listed accounts and the accounts of the listed institutions", () => {
    expect(matches({ accountIds: ["modelo-card"] })).toBe(true);
    expect(matches({ accountIds: ["exemplo-checking"] })).toBe(false);
    expect(matches({ institutionIds: [modelo] })).toBe(true);
    expect(matches({ institutionIds: [exemplo] })).toBe(false);
    expect(matches({ institutionIds: [exemplo], accountIds: ["modelo-card"] })).toBe(true);
  });

  test("leaves out accounts with no known institution when filtering by institution", () => {
    expect(matches({ institutionIds: [modelo] }, classified({ accountId: "other" }))).toBe(false);
  });

  test("matches uncategorized transactions with a null category id", () => {
    const uncategorized = classified({ categoryId: null });

    expect(matches({ categoryIds: [null] }, uncategorized)).toBe(true);
    expect(matches({ categoryIds: [groceries] }, uncategorized)).toBe(false);
    expect(matches({ categoryIds: [groceries, null] })).toBe(true);
  });

  test("filters by how the transaction counts toward cash flow", () => {
    expect(matches({ kinds: ["expense"] })).toBe(true);
    expect(matches({ kinds: ["income", "transfer"] })).toBe(false);
    expect(matches({ kinds: ["transfer"] }, classified({ id: "transfer-leg" }))).toBe(true);
  });

  test("searches the description and counterparty ignoring case and accents", () => {
    expect(matches({ search: "padaria sao" })).toBe(true);
    expect(matches({ search: "joão silva" }, classified({ counterparty: "Joao Silva" }))).toBe(
      true,
    );
    expect(matches({ search: "mercado" })).toBe(false);
  });

  test("compares amount bounds with the absolute value, inclusively", () => {
    const refund = classified({ amount: { amount: 8_990n, currency: "BRL" } });

    expect(matches({ minAmount: "89.90", maxAmount: "89,9" })).toBe(true);
    expect(matches({ minAmount: "89.90", maxAmount: "89.90" }, refund)).toBe(true);
    expect(matches({ minAmount: "89.91" })).toBe(false);
    expect(matches({ maxAmount: "89" })).toBe(false);
  });

  test("matches nothing with an empty list", () => {
    expect(matches({ accountIds: [] })).toBe(false);
  });
});

describe("filter search params", () => {
  const account = "55555555-5555-4555-8555-555555555555";
  const category = "66666666-6666-4666-8666-666666666666";

  test("round-trips every field, writing null categories as none", () => {
    const filter = {
      from: "2026-11-01",
      to: "2026-11-30",
      accountIds: [account],
      categoryIds: [category, null],
      kinds: ["expense" as const],
      search: "padaria",
      minAmount: "10",
      maxAmount: "500,50",
    };

    const params = filterToSearchParams(filter);

    expect(params.toString()).toBe(
      `from=2026-11-01&to=2026-11-30&account=${account}&category=${category}&category=none&kind=expense&q=padaria&min=10&max=500%2C50`,
    );
    expect(filterFromSearchParams(params)).toEqual({ filter, ignored: [] });
  });

  test("skips empty parameters", () => {
    expect(filterFromSearchParams(new URLSearchParams("from=&q=++"))).toEqual({
      filter: {},
      ignored: [],
    });
  });

  test("drops invalid parameters and keeps the rest", () => {
    const params = new URLSearchParams(`from=06/11/2026&kind=gift&account=${account}&min=1.5.0`);

    expect(filterFromSearchParams(params)).toEqual({
      filter: { accountIds: [account] },
      ignored: ["from", "kind", "min"],
    });
  });

  test("trims the search text", () => {
    expect(filterFromSearchParams(new URLSearchParams("q=+padaria+")).filter).toEqual({
      search: "padaria",
    });
  });
});

describe("updateFilter", () => {
  test("replaces the changed fields and keeps the rest", () => {
    expect(updateFilter({ from: "2026-11-01", search: "padaria" }, { search: "mercado" })).toEqual({
      from: "2026-11-01",
      search: "mercado",
    });
  });

  test("removes fields cleared to undefined, an empty string or an empty list", () => {
    expect(
      updateFilter(
        { from: "2026-11-01", search: "padaria", kinds: ["expense"] },
        { from: undefined, search: "", kinds: [] },
      ),
    ).toEqual({});
  });
});

describe("pageOf", () => {
  const rows = ["a", "b", "c", "d", "e"];

  test("slices the page and reports the total", () => {
    expect(pageOf(rows, 1, 2)).toEqual({ rows: ["c", "d"], total: 5, pageIndex: 1 });
  });

  test("gives a short last page", () => {
    expect(pageOf(rows, 2, 2)).toEqual({ rows: ["e"], total: 5, pageIndex: 2 });
  });

  test("clamps a page past the end to the last page", () => {
    expect(pageOf(rows, 9, 2)).toEqual({ rows: ["e"], total: 5, pageIndex: 2 });
  });

  test("gives an empty first page for an empty list", () => {
    expect(pageOf([], 3, 25)).toEqual({ rows: [], total: 0, pageIndex: 0 });
  });
});

function classifiedAs(
  id: string,
  changes: Partial<Transaction> & { kind?: "income" | "expense" | "transfer" } = {},
): ClassifiedTransaction {
  const { kind = "expense", ...rest } = changes;
  const base = { ...transaction(id, -100n, null), ...rest };
  return {
    ...base,
    cashFlow: kind === "transfer" ? { kind } : { kind, amount: base.amount },
  };
}
const ids = (rows: readonly ClassifiedTransaction[]) => rows.map((row) => row.id);

describe("sortTransactions", () => {
  const names = new Map([
    ["modelo", "Banco Modelo"],
    ["exemplo", "Banco Exemplo"],
  ]);

  test("sorts amounts as signed values, largest outflow first when ascending", () => {
    const rows = [
      classifiedAs("refund", { amount: { amount: 5000n, currency: "BRL" } }),
      classifiedAs("rent", { amount: { amount: -120_000n, currency: "BRL" } }),
      classifiedAs("coffee", { amount: { amount: -900n, currency: "BRL" } }),
    ];

    expect(ids(sortTransactions(rows, { column: "amount", direction: "asc" }, names))).toEqual([
      "rent",
      "coffee",
      "refund",
    ]);
    expect(ids(sortTransactions(rows, { column: "amount", direction: "desc" }, names))).toEqual([
      "refund",
      "coffee",
      "rent",
    ]);
  });

  test("sorts text as Portuguese, ignoring case and accents", () => {
    const rows = [
      classifiedAs("z", { description: "zebra" }),
      classifiedAs("acougue", { description: "Açougue" }),
      classifiedAs("b", { description: "banca" }),
    ];

    expect(ids(sortTransactions(rows, { column: "description", direction: "asc" }, names))).toEqual(
      ["acougue", "b", "z"],
    );
  });

  test("sorts by account name, not id", () => {
    const rows = [
      classifiedAs("n", { accountId: "modelo" }),
      classifiedAs("b", { accountId: "exemplo" }),
    ];

    expect(ids(sortTransactions(rows, { column: "account", direction: "asc" }, names))).toEqual([
      "b",
      "n",
    ]);
  });

  test("keeps the incoming order for equal values in either direction", () => {
    const rows = [classifiedAs("first"), classifiedAs("second"), classifiedAs("third")];

    expect(ids(sortTransactions(rows, { column: "status", direction: "desc" }, names))).toEqual([
      "first",
      "second",
      "third",
    ]);
  });
});

function classifiedOne(t: Transaction): ClassifiedTransaction {
  const [only] = classifyTransactions([t], context);
  if (only === undefined) throw new Error("not classified");
  return only;
}

function at(
  id: string,
  amount: bigint,
  date: string,
  description: string,
  categoryId: string | null = groceries,
  accountId = "account",
): Transaction {
  return { ...transaction(id, amount, categoryId), date, description, accountId };
}

describe("isRefundCandidate", () => {
  test("offers uncategorized money in that counts as income", () => {
    expect(isRefundCandidate(classifiedOne(transaction("t", 7_990n, null)))).toBe(true);
  });

  test("leaves out money in with a category, money out and transfers", () => {
    expect(isRefundCandidate(classifiedOne(transaction("t", 500_000n, salary)))).toBe(false);
    expect(isRefundCandidate(classifiedOne(transaction("t", -7_990n, null)))).toBe(false);
    expect(isRefundCandidate(classifiedOne(transaction("transfer-leg", 7_990n, null)))).toBe(false);
  });
});

describe("findRefundedPurchase", () => {
  test("finds the latest earlier purchase from the same merchant, ignoring refund words", () => {
    const refund = at("refund", 7_990n, "2026-11-16", "Estorno - Farmácia Central", null);
    const purchase = findRefundedPurchase(
      refund,
      [
        at("older", -3_000n, "2026-10-01", "Farmácia Central"),
        at("bought", -7_990n, "2026-11-15", "FARMACIA CENTRAL"),
        at("later", -1_000n, "2026-11-20", "Farmácia Central"),
        at("elsewhere", -7_990n, "2026-11-15", "Padaria"),
      ],
      context.categoryKinds,
    );
    expect(purchase?.id).toBe("bought");
  });

  test("finds the merchant inside a refund that adds words of its own", () => {
    const refund = at("refund", 4_500n, "2026-11-14", "Estorno parcial - Loja Online", null);
    const purchase = findRefundedPurchase(
      refund,
      [
        at("bought", -10_000n, "2026-11-09", "Loja Online"),
        at("partly-named", -10_000n, "2026-11-10", "Loja"),
      ],
      context.categoryKinds,
    );
    expect(purchase?.id).toBe("bought");
  });

  test("falls back to the same amount on the same account", () => {
    const refund = at("refund", 4_500n, "2026-11-14", "Crédito 123", null, "card");
    const purchase = findRefundedPurchase(
      refund,
      [
        at("other-account", -4_500n, "2026-11-10", "Loja Online", groceries, "checking"),
        at("bought", -4_500n, "2026-11-09", "Loja Online", groceries, "card"),
      ],
      context.categoryKinds,
    );
    expect(purchase?.id).toBe("bought");
  });

  test("finds nothing outside the window, outside expense categories or for money out", () => {
    const refund = at("refund", 7_990n, "2026-11-16", "Estorno Farmácia Central", null);
    const stale = at("stale", -7_990n, "2026-06-01", "Farmácia Central");
    const uncategorized = at("uncategorized", -7_990n, "2026-11-15", "Farmácia Central", null);
    const income = at("income", -7_990n, "2026-11-15", "Farmácia Central", salary);
    expect(
      findRefundedPurchase(refund, [stale, uncategorized, income], context.categoryKinds),
    ).toBeUndefined();
    expect(
      findRefundedPurchase(
        at("out", -7_990n, "2026-11-16", "Farmácia Central"),
        [at("bought", -7_990n, "2026-11-15", "Farmácia Central")],
        context.categoryKinds,
      ),
    ).toBeUndefined();
  });
});
