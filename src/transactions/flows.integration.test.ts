import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { insertCategory, type Category } from "../categories";
import { seedSampleData } from "../fake-provider";
import { ok } from "../shared/result";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { categorizeTransaction, markAsRefund } from "./flows";
import { countTransactionsByCategory, listTransactions } from "./store";
import type { Transaction } from "./types";

const db = createTestDatabase();
afterAll(() => db.$client.end());

const missingId = "00000000-0000-4000-8000-000000000000";

let groceries: Category;
let purchase: Transaction;

beforeEach(async () => {
  await resetDatabase(db);
  await seedSampleData(db);
  const inserted = await insertCategory(db, { name: "Groceries", kind: "expense" });
  if (!inserted.ok) throw new Error("setup failed");
  groceries = inserted.value;
  const found = (await listTransactions(db)).find((t) => t.externalId === "modelo-103");
  if (!found) throw new Error("setup failed");
  purchase = found;
});

async function categoryOf(transactionId: string): Promise<string | null | undefined> {
  const [transaction] = await listTransactions(db, { ids: [transactionId] });
  return transaction?.categoryId;
}

describe("categorizeTransaction", () => {
  test("sets a transaction's category", async () => {
    const result = await categorizeTransaction(db, {
      transactionId: purchase.id,
      categoryId: groceries.id,
    });

    expect(result).toEqual(ok(undefined));
    expect(await categoryOf(purchase.id)).toBe(groceries.id);
  });

  test("clears the category when given null", async () => {
    await categorizeTransaction(db, { transactionId: purchase.id, categoryId: groceries.id });

    await categorizeTransaction(db, { transactionId: purchase.id, categoryId: null });

    expect(await categoryOf(purchase.id)).toBeNull();
  });

  test("fails for a category that does not exist", async () => {
    const result = await categorizeTransaction(db, {
      transactionId: purchase.id,
      categoryId: missingId,
    });

    expect(result).toEqual({ ok: false, error: { kind: "category_not_found" } });
    expect(await categoryOf(purchase.id)).toBeNull();
  });

  test("fails for a transaction that does not exist", async () => {
    const result = await categorizeTransaction(db, {
      transactionId: missingId,
      categoryId: groceries.id,
    });

    expect(result).toEqual({ ok: false, error: { kind: "transaction_not_found" } });
  });
});

async function byExternalId(externalId: string): Promise<Transaction> {
  const found = (await listTransactions(db)).find((t) => t.externalId === externalId);
  if (!found) throw new Error(`no transaction ${externalId}`);
  return found;
}

describe("markAsRefund", () => {
  test("files a refund under the category of the purchase it gives money back for", async () => {
    await categorizeTransaction(db, { transactionId: purchase.id, categoryId: groceries.id });
    const refund = await byExternalId("modelo-104");

    expect(await markAsRefund(db, refund.id)).toEqual(ok({ categoryId: groceries.id }));
    expect(await categoryOf(refund.id)).toBe(groceries.id);
  });

  test("fails when no purchase in an expense category fits", async () => {
    const refund = await byExternalId("modelo-106");

    expect(await markAsRefund(db, refund.id)).toEqual({
      ok: false,
      error: { kind: "no_purchase_found" },
    });
    expect(await categoryOf(refund.id)).toBeNull();
  });

  test("fails for money out and for a transaction that does not exist", async () => {
    expect(await markAsRefund(db, purchase.id)).toEqual({
      ok: false,
      error: { kind: "not_money_in" },
    });
    expect(await markAsRefund(db, missingId)).toEqual({
      ok: false,
      error: { kind: "transaction_not_found" },
    });
  });
});

describe("countTransactionsByCategory", () => {
  test("counts each category's transactions and leaves out the uncategorized", async () => {
    await categorizeTransaction(db, { transactionId: purchase.id, categoryId: groceries.id });

    const counts = await countTransactionsByCategory(db);

    expect(counts.get(groceries.id)).toBe(1);
    expect([...counts.keys()]).not.toContain(null);
  });
});
