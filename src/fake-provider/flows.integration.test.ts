import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { listCategories, listCategorizationRules } from "../categories";
import { createTestDatabase, resetDatabase } from "../shared/test-database";
import { listTransactions } from "../transactions";
import { seedSampleData } from "./flows";

const db = createTestDatabase();
afterAll(() => db.$client.end());

beforeEach(async () => {
  await resetDatabase(db);
});

describe("seedSampleData", () => {
  test("categorizes the transactions its rules match during the first sync", async () => {
    await seedSampleData(db);

    const names = new Map((await listCategories(db)).map((c) => [c.id, c.name]));
    const categorized = (await listTransactions(db))
      .filter((t) => t.categoryId !== null)
      .map((t) => [t.externalId, names.get(t.categoryId ?? "")])
      .toSorted(([a], [b]) => String(a).localeCompare(String(b)));

    expect(categorized).toEqual([
      ["exemplo-001", "Salary"],
      ["exemplo-003", "Rent"],
      ["exemplo-004", "Utilities"],
      ["exemplo-005", "Salary"],
      ["modelo-003", "Interest"],
      ["modelo-101", "Food"],
      ["modelo-102", "Food"],
      ["modelo-107", "Fuel"],
    ]);
  });

  test("adds nothing when run again", async () => {
    await seedSampleData(db);
    const first = {
      categories: await listCategories(db),
      rules: await listCategorizationRules(db),
      transactions: await listTransactions(db),
    };

    await seedSampleData(db);

    expect({
      categories: await listCategories(db),
      rules: await listCategorizationRules(db),
      transactions: await listTransactions(db),
    }).toEqual(first);
  });
});
