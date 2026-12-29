import { describe, expect, test } from "vitest";

import type { Transaction } from "../transactions";
import { checkCorrection, detectTransfers } from "./rules";

type TransactionFields = {
  id: string;
  accountId: string;
  amount: bigint;
  date: string;
  currency?: string;
};

function transaction({
  id,
  accountId,
  amount,
  date,
  currency = "BRL",
}: TransactionFields): Transaction {
  return {
    id,
    accountId,
    externalId: `ext-${id}`,
    amount: { amount, currency },
    date,
    postingDate: null,
    description: "",
    counterparty: null,
    status: "posted",
    categoryId: null,
  };
}

const pixOut = transaction({
  id: "out",
  accountId: "exemplo",
  amount: -200_000n,
  date: "2026-11-06",
});
const pixIn = transaction({ id: "in", accountId: "modelo", amount: 200_000n, date: "2026-11-06" });

describe("detectTransfers", () => {
  test("pairs an outflow and an inflow of the same amount on different accounts", () => {
    expect(detectTransfers([pixOut, pixIn], [])).toEqual([{ outflowId: "out", inflowId: "in" }]);
  });

  test("pairs a card bill payment that posts a few days later", () => {
    const payment = transaction({
      id: "pay",
      accountId: "modelo",
      amount: -143_250n,
      date: "2026-11-20",
    });
    const received = transaction({
      id: "rcv",
      accountId: "card",
      amount: 143_250n,
      date: "2026-11-23",
    });

    expect(detectTransfers([payment, received], [])).toEqual([
      { outflowId: "pay", inflowId: "rcv" },
    ]);
  });

  test("pairs across a month boundary", () => {
    const out = transaction({
      id: "out",
      accountId: "exemplo",
      amount: -5_000n,
      date: "2026-11-30",
    });
    const into = transaction({ id: "in", accountId: "modelo", amount: 5_000n, date: "2026-12-01" });

    expect(detectTransfers([out, into], [])).toHaveLength(1);
  });

  test("does not pair transactions more than three days apart", () => {
    const late = transaction({
      id: "in",
      accountId: "modelo",
      amount: 200_000n,
      date: "2026-11-10",
    });

    expect(detectTransfers([pixOut, late], [])).toEqual([]);
  });

  test("does not pair transactions on the same account", () => {
    const sameAccount = transaction({
      id: "in",
      accountId: "exemplo",
      amount: 200_000n,
      date: "2026-11-06",
    });

    expect(detectTransfers([pixOut, sameAccount], [])).toEqual([]);
  });

  test("does not pair different currencies or amounts", () => {
    const usd = transaction({
      id: "usd",
      accountId: "modelo",
      amount: 200_000n,
      date: "2026-11-06",
      currency: "USD",
    });
    const off = transaction({
      id: "off",
      accountId: "modelo",
      amount: 199_999n,
      date: "2026-11-06",
    });

    expect(detectTransfers([pixOut, usd, off], [])).toEqual([]);
  });

  test("uses each transaction in one pair at most", () => {
    const secondOut = transaction({
      id: "out2",
      accountId: "exemplo",
      amount: -200_000n,
      date: "2026-11-06",
    });

    expect(detectTransfers([pixOut, secondOut, pixIn], [])).toEqual([
      { outflowId: "out", inflowId: "in" },
    ]);
  });

  test("matches each outflow to the closest-dated inflow", () => {
    const early = transaction({
      id: "early",
      accountId: "modelo",
      amount: 200_000n,
      date: "2026-11-04",
    });
    const sameDay = transaction({
      id: "same",
      accountId: "modelo",
      amount: 200_000n,
      date: "2026-11-06",
    });

    expect(detectTransfers([early, pixOut, sameDay], [])).toEqual([
      { outflowId: "out", inflowId: "same" },
    ]);
  });

  test("breaks ties by id regardless of input order", () => {
    const a = transaction({ id: "a", accountId: "modelo", amount: 200_000n, date: "2026-11-06" });
    const b = transaction({ id: "b", accountId: "card", amount: 200_000n, date: "2026-11-06" });

    expect(detectTransfers([b, pixOut, a], [])).toEqual([{ outflowId: "out", inflowId: "a" }]);
  });

  test("never pairs a rejected pair again", () => {
    const corrections = [{ outflowId: "out", inflowId: "in", verdict: "rejected" as const }];

    expect(detectTransfers([pixOut, pixIn], corrections)).toEqual([]);
  });

  test("a rejection leaves the transactions free for other matches", () => {
    const other = transaction({
      id: "other",
      accountId: "card",
      amount: 200_000n,
      date: "2026-11-07",
    });
    const corrections = [{ outflowId: "out", inflowId: "in", verdict: "rejected" as const }];

    expect(detectTransfers([pixOut, pixIn, other], corrections)).toEqual([
      { outflowId: "out", inflowId: "other" },
    ]);
  });

  test("keeps a confirmed pair the rule would not find", () => {
    const partial = transaction({
      id: "partial",
      accountId: "modelo",
      amount: 150_000n,
      date: "2026-11-20",
    });
    const corrections = [{ outflowId: "out", inflowId: "partial", verdict: "confirmed" as const }];

    expect(detectTransfers([pixOut, pixIn, partial], corrections)).toEqual([
      { outflowId: "out", inflowId: "partial" },
    ]);
  });

  test("returns nothing for no transactions", () => {
    expect(detectTransfers([], [])).toEqual([]);
  });
});

describe("checkCorrection", () => {
  const otherIn = transaction({
    id: "in-2",
    accountId: "card",
    amount: 200_000n,
    date: "2026-11-07",
  });
  const transactions = [pixOut, pixIn, otherIn];

  test("accepts a confirmed pair of an outflow and an inflow", () => {
    const correction = { outflowId: "out", inflowId: "in", verdict: "confirmed" } as const;

    expect(checkCorrection(correction, { transactions, corrections: [] })).toEqual({
      ok: true,
      value: correction,
    });
  });

  test("rejects a pair whose transaction does not exist", () => {
    const correction = { outflowId: "out", inflowId: "missing", verdict: "rejected" } as const;

    expect(checkCorrection(correction, { transactions, corrections: [] })).toEqual({
      ok: false,
      error: { kind: "transaction_not_found", transactionId: "missing" },
    });
  });

  test("rejects a pair with the directions swapped", () => {
    const correction = { outflowId: "in", inflowId: "out", verdict: "confirmed" } as const;

    expect(checkCorrection(correction, { transactions, corrections: [] })).toEqual({
      ok: false,
      error: { kind: "not_an_outflow_and_inflow" },
    });
  });

  test("rejects confirming a transaction that another confirmed pair holds", () => {
    const existing = { outflowId: "out", inflowId: "in", verdict: "confirmed" } as const;
    const correction = { outflowId: "out", inflowId: "in-2", verdict: "confirmed" } as const;

    expect(checkCorrection(correction, { transactions, corrections: [existing] })).toEqual({
      ok: false,
      error: { kind: "already_paired", transactionId: "out" },
    });
  });

  test("allows changing the verdict on the same pair", () => {
    const existing = { outflowId: "out", inflowId: "in", verdict: "rejected" } as const;
    const correction = { outflowId: "out", inflowId: "in", verdict: "confirmed" } as const;

    expect(checkCorrection(correction, { transactions, corrections: [existing] }).ok).toBe(true);
  });

  test("allows rejecting a pair that shares a transaction with a confirmed pair", () => {
    const existing = { outflowId: "out", inflowId: "in", verdict: "confirmed" } as const;
    const correction = { outflowId: "out", inflowId: "in-2", verdict: "rejected" } as const;

    expect(checkCorrection(correction, { transactions, corrections: [existing] }).ok).toBe(true);
  });
});
