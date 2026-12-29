import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { seedSampleData } from "../fake-provider";
import { ok } from "../shared/result";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { listTransactions } from "../transactions";
import { correctTransfer } from "./flows";
import { listTransferCorrections } from "./store";

const db = createTestDatabase();
afterAll(() => db.$client.end());

let ids: Map<string, string>;

beforeEach(async () => {
  await resetDatabase(db);
  await seedSampleData(db);
  ids = new Map((await listTransactions(db)).map((t) => [t.externalId, t.id]));
});

function id(externalId: string): string {
  const found = ids.get(externalId);
  if (!found) throw new Error(`No sample transaction ${externalId}`);
  return found;
}

describe("correctTransfer", () => {
  test("stores the verdict, replacing an earlier one on the same pair", async () => {
    const pair = { outflowId: id("exemplo-002"), inflowId: id("modelo-001") };

    await correctTransfer(db, { ...pair, verdict: "rejected" });
    const result = await correctTransfer(db, { ...pair, verdict: "confirmed" });

    expect(result).toEqual(ok(undefined));
    expect(await listTransferCorrections(db)).toEqual([{ ...pair, verdict: "confirmed" }]);
  });

  test("refuses to confirm a pair that reuses a confirmed transaction", async () => {
    await correctTransfer(db, {
      outflowId: id("exemplo-002"),
      inflowId: id("modelo-001"),
      verdict: "confirmed",
    });

    const result = await correctTransfer(db, {
      outflowId: id("exemplo-006"),
      inflowId: id("modelo-001"),
      verdict: "confirmed",
    });

    expect(result).toEqual({
      ok: false,
      error: { kind: "already_paired", transactionId: id("modelo-001") },
    });
    expect(await listTransferCorrections(db)).toHaveLength(1);
  });

  test("refuses a pair whose outflow is an inflow", async () => {
    const result = await correctTransfer(db, {
      outflowId: id("modelo-001"),
      inflowId: id("exemplo-001"),
      verdict: "confirmed",
    });

    expect(result).toEqual({ ok: false, error: { kind: "not_an_outflow_and_inflow" } });
  });

  test("refuses a pair with a transaction that does not exist", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";

    const result = await correctTransfer(db, {
      outflowId: id("exemplo-002"),
      inflowId: missing,
      verdict: "rejected",
    });

    expect(result).toEqual({
      ok: false,
      error: { kind: "transaction_not_found", transactionId: missing },
    });
  });
});
