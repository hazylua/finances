import { describe, expect, test } from "vitest";

import { netPosition } from "./rules";

const money = (amount: bigint, currency = "BRL") => ({ balance: { amount, currency } });

describe("netPosition", () => {
  test("subtracts what is owed on cards from what is held", () => {
    expect(netPosition([money(511_266n), money(207_984n), money(-6_790n)])).toEqual([
      { amount: 712_460n, currency: "BRL" },
    ]);
  });

  test("keeps one total per currency, sorted by currency", () => {
    expect(netPosition([money(500n, "USD"), money(100n), money(-50n, "USD")])).toEqual([
      { amount: 100n, currency: "BRL" },
      { amount: 450n, currency: "USD" },
    ]);
  });

  test("returns no totals without accounts", () => {
    expect(netPosition([])).toEqual([]);
  });
});
