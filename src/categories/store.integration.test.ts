import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { ok } from "../shared/result";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { insertCategorizationRule, insertCategory, listCategorizationRules } from "./store";

const db = createTestDatabase();
afterAll(() => db.$client.end());

beforeEach(async () => {
  await resetDatabase(db);
});

describe("insertCategory", () => {
  test("refuses a name that is already taken", async () => {
    await insertCategory(db, { name: "Groceries", kind: "expense" });

    const result = await insertCategory(db, { name: "Groceries", kind: "income" });

    expect(result).toEqual({ ok: false, error: { kind: "name_taken" } });
  });
});

describe("categorization rules", () => {
  test("refuses a rule for a category that does not exist", async () => {
    const result = await insertCategorizationRule(db, {
      categoryId: "00000000-0000-4000-8000-000000000000",
      descriptionContains: "padaria",
    });

    expect(result).toEqual({ ok: false, error: { kind: "category_not_found" } });
  });

  test("are listed in the order they were added, which is the order they apply in", async () => {
    const food = await insertCategory(db, { name: "Food", kind: "expense" });
    if (!food.ok) throw new Error("setup failed");
    const rules = ["padaria", "supermercado", "restaurante"].map((text) => ({
      categoryId: food.value.id,
      descriptionContains: text,
    }));

    for (const rule of rules) {
      expect(await insertCategorizationRule(db, rule)).toEqual(ok(rule));
    }

    expect(await listCategorizationRules(db)).toEqual(rules);
  });
});
