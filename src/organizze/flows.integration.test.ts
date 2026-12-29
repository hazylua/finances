import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { listAccounts } from "../accounts";
import { listCategories } from "../categories";
import { findConnection, listConnections, setConnectionStatus } from "../connections";
import { buildOverview } from "../reports";
import { findProviderSettings } from "../settings";
import { createSecretBox } from "../shared/secret-box";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { syncConnection, syncDueConnections } from "../sync";
import { loadOrganizzeProvider, saveOrganizzeSettings } from "./flows";
import { ORGANIZZE_PROVIDER_NAME } from "./provider";

const db = createTestDatabase();
afterAll(() => db.$client.end());
beforeEach(() => resetDatabase(db));

const box = await createSecretBox(btoa(String.fromCharCode(...new Uint8Array(32).fill(1))));
const NOW = new Date("2026-12-08T15:00:00Z");
const settings = {
  enabled: true,
  email: "me@example.com",
  apiKey: "secret-key",
  syncIntervalMinutes: 60,
};

describe("saveOrganizzeSettings", () => {
  test("seals the key, stores the settings and adds one connection", async () => {
    expect(await saveOrganizzeSettings(db, box, settings, NOW)).toEqual({
      ok: true,
      value: undefined,
    });

    const saved = await findProviderSettings(db, ORGANIZZE_PROVIDER_NAME);
    expect(saved).toMatchObject({
      enabled: true,
      syncIntervalMinutes: 60,
      options: { email: "me@example.com" },
      hasSecret: true,
    });
    const [connection] = await listConnections(db);
    expect(connection).toMatchObject({
      providerName: ORGANIZZE_PROVIDER_NAME,
      externalId: "me@example.com",
    });
  });

  test("keeps the stored key when none is given, and moves the connection to a new email", async () => {
    await saveOrganizzeSettings(db, box, settings, NOW);
    const [before] = await listConnections(db);
    if (before === undefined) {
      throw new Error("No connection was added");
    }
    await setConnectionStatus(db, before.id, "needs_reauthorization");

    const again = { ...settings, apiKey: undefined, email: "new@example.com" };
    expect((await saveOrganizzeSettings(db, box, again, NOW)).ok).toBe(true);

    const after = await findConnection(db, before.id);
    expect(after).toMatchObject({ externalId: "new@example.com", status: "active" });
    expect(await listConnections(db)).toHaveLength(1);
    expect((await findProviderSettings(db, ORGANIZZE_PROVIDER_NAME))?.hasSecret).toBe(true);
  });

  test("refuses to turn on without a key, or to store one without an encryption key", async () => {
    expect(await saveOrganizzeSettings(db, box, { ...settings, apiKey: undefined }, NOW)).toEqual({
      ok: false,
      error: "api_key_required",
    });
    expect(await saveOrganizzeSettings(db, undefined, settings, NOW)).toEqual({
      ok: false,
      error: "encryption_not_configured",
    });
  });
});

describe("loadOrganizzeProvider", () => {
  test("builds a client with the opened key, and nothing while turned off", async () => {
    await saveOrganizzeSettings(db, box, settings, NOW);
    let authorization: string | null = null;
    const fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("Authorization");
      return Response.json([]);
    }) as typeof globalThis.fetch;

    const provider = await loadOrganizzeProvider(db, box, { now: () => NOW, fetch });
    await provider?.fetchAccounts("me@example.com");
    expect(authorization).toBe(`Basic ${btoa("me@example.com:secret-key")}`);

    await saveOrganizzeSettings(db, box, { ...settings, enabled: false, apiKey: undefined }, NOW);
    expect(await loadOrganizzeProvider(db, box, { now: () => NOW })).toBeUndefined();
  });
});

describe("syncDueConnections", () => {
  test("skips a provider whose interval is null", async () => {
    await saveOrganizzeSettings(db, box, settings, NOW);
    let asked = false;
    const results = await syncDueConnections({
      db,
      provider: async () => {
        asked = true;
        return undefined;
      },
      syncInterval: async () => null,
      now: () => NOW,
    });
    expect(results).toEqual([]);
    expect(asked).toBe(false);
  });
});

describe("a sync from Organizze", () => {
  const history = [
    {
      id: 101,
      description: "Salário",
      date: "2026-11-15",
      paid: true,
      amount_cents: 500_000,
      account_id: 1,
      account_type: "Account",
      credit_card_id: null,
      category_id: 6,
    },
    {
      id: 102,
      description: "Mercado",
      date: "2026-12-02",
      paid: true,
      amount_cents: -15_000,
      account_id: 3,
      account_type: "CreditCard",
      credit_card_id: 3,
      category_id: 5,
    },
    {
      id: 103,
      description: "Pagamento fatura",
      date: "2026-12-05",
      paid: true,
      amount_cents: -20_000,
      account_id: 1,
      account_type: "Account",
      credit_card_id: null,
      category_id: null,
      paid_credit_card_id: 3,
    },
  ];
  const fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^.*\/rest\/v2/, "");
    const params = url.searchParams;
    switch (path) {
      case "/accounts":
        return Response.json([
          {
            id: 1,
            name: "Conta",
            type: "checking",
            archived: false,
            created_at: "2026-11-15T09:00:00-03:00",
          },
        ]);
      case "/credit_cards":
        return Response.json([{ id: 3, name: "Cartão", archived: false }]);
      case "/credit_cards/3/invoices":
        return Response.json([
          { id: 7, starting_date: "2026-11-26", closing_date: "2026-12-25", balance_cents: 15_000 },
        ]);
      case "/categories":
        return Response.json([
          { id: 5, name: "Mercado", parent_id: null },
          { id: 6, name: "Salário", parent_id: null },
        ]);
      case "/transactions":
        return Response.json(
          history.filter(
            (t) =>
              (params.get("start_date") ?? "") <= t.date &&
              t.date <= (params.get("end_date") ?? "") &&
              (!params.has("account_id") || String(t.account_id) === params.get("account_id")),
          ),
        );
      default:
        return new Response(null, { status: 404 });
    }
  }) as typeof globalThis.fetch;

  test("stores balances, files transactions under Organizze's categories and keeps bill payments out of spending", async () => {
    await saveOrganizzeSettings(db, box, settings, NOW);
    const [connection] = await listConnections(db);
    if (connection === undefined) {
      throw new Error("No connection was added");
    }

    const result = await syncConnection(
      {
        db,
        provider: () => loadOrganizzeProvider(db, box, { now: () => NOW, fetch }),
        now: () => NOW,
      },
      connection.id,
    );
    expect(result).toMatchObject({ ok: true, value: { transactionsUpserted: 3 } });

    const accounts = await listAccounts(db, { connectionId: connection.id });
    expect(
      accounts.map((account) => [account.externalId, account.balance.amount]).toSorted(),
    ).toEqual([
      ["account:1", 480_000n],
      ["card:3", -15_000n],
    ]);
    expect((await listCategories(db)).map(({ name, kind }) => ({ name, kind }))).toEqual([
      { name: "Mercado", kind: "expense" },
      { name: "Salário", kind: "income" },
    ]);

    const overview = await buildOverview(db, "2026-12-08");
    expect(overview.thisMonth).toEqual([
      {
        currency: "BRL",
        income: { amount: 0n, currency: "BRL" },
        expenses: { amount: 15_000n, currency: "BRL" },
        net: { amount: -15_000n, currency: "BRL" },
      },
    ]);
    expect(overview.spending.totals[0]?.current).toEqual({ amount: 15_000n, currency: "BRL" });
  });
});
