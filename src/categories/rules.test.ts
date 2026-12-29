import { describe, expect, test } from "vitest";

import { suggestCategory } from "./rules";

const groceries = "11111111-1111-4111-8111-111111111111";
const bakery = "22222222-2222-4222-8222-222222222222";

describe("suggestCategory", () => {
  test("matches ignoring case, accents and repeated spaces", () => {
    const rules = [{ categoryId: bakery, descriptionContains: "padaria sao joao" }];

    expect(suggestCategory("PAG*PADARIA  SÃO JOÃO", rules)).toBe(bakery);
  });

  test("uses the first matching rule", () => {
    const rules = [
      { categoryId: bakery, descriptionContains: "padaria" },
      { categoryId: groceries, descriptionContains: "pão" },
    ];

    expect(suggestCategory("Padaria Pão Quente", rules)).toBe(bakery);
  });

  test("returns null when no rule matches", () => {
    const rules = [{ categoryId: bakery, descriptionContains: "padaria" }];

    expect(suggestCategory("Farmácia Central", rules)).toBeNull();
  });

  test("returns null with no rules", () => {
    expect(suggestCategory("Farmácia Central", [])).toBeNull();
  });
});
