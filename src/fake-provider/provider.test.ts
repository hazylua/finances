import { describe, expect, test } from "vitest";

import { importedAccountSchema } from "../accounts";
import { importedTransactionSchema, type ImportedTransaction } from "../transactions";
import { createFakeProvider } from "./provider";
import { BANCO_MODELO_CONNECTION, sampleDataset } from "./sample-data";

const extra: ImportedTransaction = {
  externalId: "new-1",
  accountExternalId: "modelo-card",
  amount: { amount: -1_000n, currency: "BRL" },
  date: "2026-12-02",
  postingDate: null,
  description: "Café",
  counterparty: null,
  status: "pending",
};

describe("createFakeProvider", () => {
  test("serves sample data that passes the domain schemas", async () => {
    const provider = createFakeProvider(sampleDataset);

    for (const connection of sampleDataset.keys()) {
      const accounts = await provider.fetchAccounts(connection);
      const changes = await provider.fetchTransactionChanges({
        connectionExternalId: connection,
        cursor: null,
      });

      expect(
        accounts.ok && accounts.value.every((a) => importedAccountSchema.safeParse(a).success),
      ).toBe(true);
      expect(
        changes.ok &&
          changes.value.upserted.every((t) => importedTransactionSchema.safeParse(t).success),
      ).toBe(true);
    }
  });

  test("returns only transactions added after the cursor", async () => {
    const modelo = sampleDataset.get(BANCO_MODELO_CONNECTION);
    if (!modelo) throw new Error("sample dataset has no Banco Modelo connection");
    const first = await createFakeProvider(sampleDataset).fetchTransactionChanges({
      connectionExternalId: BANCO_MODELO_CONNECTION,
      cursor: null,
    });
    if (!first.ok) throw new Error("expected the first fetch to succeed");

    const grown = new Map([
      [BANCO_MODELO_CONNECTION, { ...modelo, transactions: [...modelo.transactions, extra] }],
    ]);
    const second = await createFakeProvider(grown).fetchTransactionChanges({
      connectionExternalId: BANCO_MODELO_CONNECTION,
      cursor: first.value.cursor,
    });

    expect(second.ok && second.value.upserted).toEqual([extra]);
  });

  test("returns no changes when nothing was added", async () => {
    const provider = createFakeProvider(sampleDataset);
    const first = await provider.fetchTransactionChanges({
      connectionExternalId: BANCO_MODELO_CONNECTION,
      cursor: null,
    });
    if (!first.ok) throw new Error("expected the first fetch to succeed");

    const second = await provider.fetchTransactionChanges({
      connectionExternalId: BANCO_MODELO_CONNECTION,
      cursor: first.value.cursor,
    });

    expect(second.ok && second.value.upserted).toEqual([]);
  });

  test("reports an unknown connection as an expected failure", async () => {
    const provider = createFakeProvider(sampleDataset);

    expect(await provider.fetchAccounts("missing")).toEqual({
      ok: false,
      error: { kind: "connection_not_found" },
    });
  });
});
