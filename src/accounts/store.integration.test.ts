import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { seedSampleData } from "../fake-provider";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { listAccountOverviews } from "./store";

const db = createTestDatabase();
afterAll(() => db.$client.end());

beforeEach(async () => {
  await resetDatabase(db);
});

describe("listAccountOverviews", () => {
  test("lists accounts with their institution, by institution then account name", async () => {
    await seedSampleData(db);

    const overviews = await listAccountOverviews(db);

    expect(
      overviews.map((account) => [
        account.institution.name,
        account.name,
        account.connectionStatus,
      ]),
    ).toEqual([
      ["Banco Exemplo", "Conta Corrente", "active"],
      ["Banco Modelo", "Cartão de crédito", "active"],
      ["Banco Modelo", "Conta", "active"],
    ]);
    expect(overviews[1]?.balance).toEqual({ amount: -6_790n, currency: "BRL" });
  });
});
