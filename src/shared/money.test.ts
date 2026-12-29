import { describe, expect, test } from "vitest";

import {
  addMoney,
  compareMagnitude,
  moneySchema,
  negateMoney,
  subtractMoney,
  sumMoney,
  toDecimalString,
} from "./money";

const brl = (amount: bigint) => ({ amount, currency: "BRL" });

describe("money", () => {
  test("adds amounts that floats get wrong, exactly", () => {
    expect(addMoney(brl(10n), brl(20n))).toEqual(brl(30n));
  });

  test("sums ten thousand centavo values without drift", () => {
    const values = Array.from({ length: 10_000 }, () => brl(1n));

    expect(sumMoney(values, "BRL")).toEqual(brl(10_000n));
  });

  test("sums an empty list to zero in the given currency", () => {
    expect(sumMoney([], "USD")).toEqual({ amount: 0n, currency: "USD" });
  });

  test("handles negative amounts", () => {
    expect(addMoney(brl(-4590n), brl(1000n))).toEqual(brl(-3590n));
    expect(negateMoney(brl(-4590n))).toEqual(brl(4590n));
    expect(subtractMoney(brl(100n), brl(250n))).toEqual(brl(-150n));
  });

  test("refuses to combine different currencies", () => {
    expect(() => addMoney(brl(100n), { amount: 100n, currency: "USD" })).toThrow(/BRL and USD/);
  });

  test("schema rejects floating-point amounts", () => {
    expect(moneySchema.safeParse({ amount: 10.5, currency: "BRL" }).success).toBe(false);
  });

  test("schema rejects unknown currency codes", () => {
    expect(moneySchema.safeParse({ amount: 100n, currency: "XYZ" }).success).toBe(false);
    expect(moneySchema.safeParse({ amount: 100n, currency: "brl" }).success).toBe(false);
  });
});

describe("toDecimalString", () => {
  test("writes minor units as an exact decimal", () => {
    expect(toDecimalString(brl(-123_456n))).toBe("-1234.56");
    expect(toDecimalString(brl(5n))).toBe("0.05");
    expect(toDecimalString({ amount: 1_500n, currency: "JPY" })).toBe("1500");
  });

  test("keeps amounts beyond float precision exact", () => {
    expect(toDecimalString(brl(9_007_199_254_740_993n))).toBe("90071992547409.93");
  });
});

describe("compareMagnitude", () => {
  test("compares the absolute value with a decimal in major units", () => {
    expect(compareMagnitude(brl(-8_990n), "89.90")).toBe(0);
    expect(compareMagnitude(brl(8_990n), "89,9")).toBe(0);
    expect(compareMagnitude(brl(8_990n), "89.91")).toBeLessThan(0);
    expect(compareMagnitude(brl(8_990n), "89")).toBeGreaterThan(0);
  });

  test("handles bounds with more decimals than the currency", () => {
    expect(compareMagnitude(brl(8_990n), "89.9001")).toBeLessThan(0);
    expect(compareMagnitude({ amount: 50n, currency: "JPY" }, "49.5")).toBeGreaterThan(0);
  });
});
