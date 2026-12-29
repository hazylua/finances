import { describe, expect, test } from "vitest";

import { createOrganizzeClient, nextPageUrl } from "./client";
import { accountBalance, categoriesById, currentInvoice, toImportedTransaction } from "./mapping";
import { createOrganizzeProvider } from "./provider";

const BASE = "https://organizze.test/rest/v2";
const NOW = new Date("2026-12-08T15:00:00Z");

type Route = (url: URL) => Response;

function stubFetch(routes: Record<string, Route>) {
  const requests: { url: URL; headers: Headers }[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    requests.push({ url, headers: new Headers(init?.headers) });
    const route = routes[url.pathname.replace("/rest/v2", "")];
    return route ? route(url) : new Response("not found", { status: 404 });
  };
  return { fetch: fetch as typeof globalThis.fetch, requests };
}

function json(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json", ...headers },
  });
}

const transaction = {
  id: 10,
  description: " Mercado ",
  date: "2026-12-01",
  paid: true,
  amount_cents: -12_345,
  account_id: 1,
  credit_card_id: null,
};

describe("toImportedTransaction", () => {
  test("keeps the sign, marks unpaid as pending, and puts card purchases on the card", () => {
    expect(toImportedTransaction(transaction)).toEqual({
      externalId: "10",
      accountExternalId: "account:1",
      amount: { amount: -12_345n, currency: "BRL" },
      date: "2026-12-01",
      postingDate: "2026-12-01",
      description: "Mercado",
      counterparty: null,
      status: "posted",
      transfer: false,
    });
    expect(
      toImportedTransaction({ ...transaction, paid: false, account_id: 9, credit_card_id: 3 }),
    ).toMatchObject({ accountExternalId: "card:3", status: "pending", postingDate: null });
    expect(
      toImportedTransaction({ ...transaction, account_id: null, credit_card_id: null }),
    ).toBeUndefined();
  });
});

describe("toImportedTransaction transfers", () => {
  test("marks transfers between accounts and card bill payments", () => {
    expect(toImportedTransaction({ ...transaction, oposite_transaction_id: 63 })?.transfer).toBe(
      true,
    );
    expect(toImportedTransaction({ ...transaction, paid_credit_card_id: 3 })?.transfer).toBe(true);
  });
});

describe("accountBalance", () => {
  test("sums the account's paid transactions up to today, leaving card purchases out", () => {
    const history = [
      { ...transaction, id: 1, amount_cents: 100_000 },
      { ...transaction, id: 2, amount_cents: -25_000 },
      { ...transaction, id: 3, amount_cents: -5_000, paid: false },
      { ...transaction, id: 4, amount_cents: -7_000, date: "2026-12-20" },
      {
        ...transaction,
        id: 5,
        amount_cents: -9_000,
        account_type: "CreditCard",
        credit_card_id: 1,
      },
      { ...transaction, id: 6, amount_cents: -1_000, account_id: 2 },
    ];
    expect(accountBalance(1, history, "2026-12-08")).toBe(75_000);
  });
});

describe("categoriesById", () => {
  test("takes each used category's kind from the net sign of its transactions", () => {
    const categories = [
      { id: 1, name: " Mercado ", parent_id: null },
      { id: 2, name: "Salário", parent_id: null },
      { id: 3, name: "Unused", parent_id: null },
    ];
    const history = [
      { ...transaction, category_id: 1, amount_cents: -10_000 },
      { ...transaction, category_id: 1, amount_cents: 2_000 },
      { ...transaction, category_id: 2, amount_cents: 500_000 },
    ];
    expect(categoriesById(categories, history)).toEqual(
      new Map([
        [1, { name: "Mercado", kind: "expense" }],
        [2, { name: "Salário", kind: "income" }],
      ]),
    );
  });
});

describe("currentInvoice", () => {
  test("picks the invoice whose period holds today", () => {
    const invoices = [
      { id: 1, starting_date: "2026-11-01", closing_date: "2026-11-30", balance_cents: -100 },
      { id: 2, starting_date: "2026-12-01", closing_date: "2026-12-31", balance_cents: -200 },
    ];
    expect(currentInvoice(invoices, "2026-12-08")?.id).toBe(2);
    expect(currentInvoice(invoices, "2027-01-02")).toBeUndefined();
  });
});

describe("nextPageUrl", () => {
  test("follows rel=next inside the API only", () => {
    expect(
      nextPageUrl(
        `<${BASE}/transactions?page=2>; rel="next", <${BASE}/transactions?page=5>; rel="last"`,
        BASE,
      ),
    ).toBe(`${BASE}/transactions?page=2`);
    expect(nextPageUrl(`<https://elsewhere.test/x>; rel="next"`, BASE)).toBeUndefined();
    expect(nextPageUrl(null, BASE)).toBeUndefined();
  });
});

function provider(fetch: typeof globalThis.fetch) {
  const client = createOrganizzeClient(
    { email: "me@example.com", apiKey: "key" },
    { baseUrl: BASE, fetch, now: () => NOW },
  );
  return createOrganizzeProvider(client, { now: () => NOW });
}

function answer(response: Response) {
  return provider(stubFetch({ "/accounts": () => response }).fetch);
}

describe("createOrganizzeProvider", () => {
  const routes: Record<string, Route> = {
    "/accounts": () =>
      json([
        {
          id: 1,
          name: "Banco Modelo",
          type: "checking",
          archived: false,
          created_at: "2025-06-10T10:00:00-03:00",
        },
        {
          id: 2,
          name: "Old",
          type: "savings",
          archived: true,
          created_at: "2020-01-01T10:00:00-03:00",
        },
      ]),
    "/credit_cards": () => json([{ id: 3, name: "Banco Modelo card", archived: false }]),
    "/categories": () => json([{ id: 5, name: "Mercado", parent_id: null }]),
    "/credit_cards/3/invoices": () =>
      json([
        { id: 7, starting_date: "2026-12-01", closing_date: "2026-12-31", balance_cents: -9_900 },
      ]),
    "/transactions": (url) =>
      url.searchParams.has("account_id")
        ? json(
            url.searchParams.get("start_date") === "2025-06-10"
              ? [{ ...transaction, id: 1, date: "2025-06-10", amount_cents: 600_000 }]
              : [{ ...transaction, id: 2, amount_cents: -100_000 }],
          )
        : (url.searchParams.get("end_date") ?? "") < transaction.date
          ? json([])
          : url.searchParams.get("page") === "2"
            ? json([{ ...transaction, id: 11, credit_card_id: 3 }])
            : json([{ ...transaction, category_id: 5 }], {
                Link: `<${BASE}/transactions?page=2&end_date=2026-12-08>; rel="next"`,
              }),
  };

  test("reports open accounts with their balance and cards with what the open invoice owes", async () => {
    const stub = stubFetch(routes);
    const accounts = await provider(stub.fetch).fetchAccounts("me@example.com");

    expect(accounts).toEqual({
      ok: true,
      value: [
        {
          externalId: "account:1",
          name: "Banco Modelo",
          kind: "checking",
          balance: { amount: 500_000n, currency: "BRL" },
        },
        {
          externalId: "card:3",
          name: "Banco Modelo card",
          kind: "credit_card",
          balance: { amount: -9_900n, currency: "BRL" },
        },
      ],
    });
    const first = stub.requests[0];
    expect(first?.headers.get("Authorization")).toBe(`Basic ${btoa("me@example.com:key")}`);
    expect(first?.headers.get("User-Agent")).toMatch(/\S/);
    const history = stub.requests.filter((request) => request.url.searchParams.has("account_id"));
    expect(
      history.map((r) => [
        r.url.searchParams.get("start_date"),
        r.url.searchParams.get("end_date"),
      ]),
    ).toEqual([
      ["2025-06-10", "2026-05-31"],
      ["2026-06-01", "2026-12-08"],
    ]);
  });

  test("reads every page, 24 months back on the first sync and 90 days after", async () => {
    const stub = stubFetch(routes);
    const first = await provider(stub.fetch).fetchTransactionChanges({
      connectionExternalId: "me@example.com",
      cursor: null,
    });
    expect(first.ok && first.value.upserted.map((t) => t.externalId)).toEqual(["10", "11"]);
    expect(first.ok && first.value.categories).toEqual(
      new Map([["10", { name: "Mercado", kind: "expense" }]]),
    );
    expect(first.ok && first.value.removals).toEqual({ kind: "missing_since", from: "2024-12-01" });
    expect(
      stub.requests
        .filter((r) => !r.url.searchParams.has("page") && r.url.pathname.endsWith("/transactions"))
        .map((r) => [r.url.searchParams.get("start_date"), r.url.searchParams.get("end_date")]),
    ).toEqual([
      ["2024-12-01", "2025-11-30"],
      ["2025-12-01", "2026-11-30"],
      ["2026-12-01", "2026-12-08"],
    ]);

    const later = await provider(stubFetch(routes).fetch).fetchTransactionChanges({
      connectionExternalId: "me@example.com",
      cursor: "2026-12-01",
    });
    expect(later.ok && later.value.removals).toEqual({ kind: "missing_since", from: "2026-09-09" });
  });

  test("turns refused credentials, rate limits and outages into provider errors", async () => {
    expect(await answer(new Response(null, { status: 401 })).fetchAccounts("x")).toEqual({
      ok: false,
      error: { kind: "needs_reauthorization" },
    });
    expect(
      await answer(
        new Response(null, { status: 429, headers: { "Retry-After": "30" } }),
      ).fetchAccounts("x"),
    ).toEqual({
      ok: false,
      error: { kind: "rate_limited", retryAt: new Date(NOW.getTime() + 30_000) },
    });
    expect(await answer(new Response(null, { status: 503 })).fetchAccounts("x")).toEqual({
      ok: false,
      error: { kind: "unavailable", detail: "HTTP 503" },
    });
    expect(await answer(json({ unexpected: true })).fetchAccounts("x")).toEqual({
      ok: false,
      error: { kind: "unavailable", detail: "unreadable answer" },
    });
  });
});
