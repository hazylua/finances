import { daysBetween } from "../shared/dates";
import { err, ok, type Result } from "../shared/result";
import type { Transaction } from "../transactions";
import type { TransferCorrection, TransferPair } from "./types";

const MAX_DAYS_APART = 3;

export function detectTransfers(
  transactions: readonly Transaction[],
  corrections: readonly TransferCorrection[],
): TransferPair[] {
  const confirmed = corrections
    .filter((correction) => correction.verdict === "confirmed")
    .map(({ outflowId, inflowId }) => ({ outflowId, inflowId }));
  const rejected = new Set(
    corrections.filter((correction) => correction.verdict === "rejected").map(pairKey),
  );
  const paired = new Set(confirmed.flatMap((pair) => [pair.outflowId, pair.inflowId]));

  const outflows = transactions.filter((t) => t.amount.amount < 0n).toSorted(byDateThenId);
  const inflowsByAmount = new Map<string, Transaction[]>();
  for (const inflow of transactions.filter((t) => t.amount.amount > 0n).toSorted(byDateThenId)) {
    const key = amountKey(inflow.amount.currency, inflow.amount.amount);
    const group = inflowsByAmount.get(key);
    if (group) {
      group.push(inflow);
    } else {
      inflowsByAmount.set(key, [inflow]);
    }
  }

  const detected: TransferPair[] = [];
  for (const outflow of outflows) {
    if (paired.has(outflow.id)) {
      continue;
    }
    const sameAmount =
      inflowsByAmount.get(amountKey(outflow.amount.currency, -outflow.amount.amount)) ?? [];
    const inflow = closestMatch(
      outflow,
      sameAmount.filter(
        (candidate) =>
          !paired.has(candidate.id) &&
          !rejected.has(pairKey({ outflowId: outflow.id, inflowId: candidate.id })) &&
          isTransferCandidate(outflow, candidate),
      ),
    );
    if (inflow) {
      detected.push({ outflowId: outflow.id, inflowId: inflow.id });
      paired.add(outflow.id);
      paired.add(inflow.id);
    }
  }

  return [...confirmed, ...detected];
}

function isTransferCandidate(outflow: Transaction, inflow: Transaction): boolean {
  return (
    outflow.accountId !== inflow.accountId &&
    outflow.amount.currency === inflow.amount.currency &&
    outflow.amount.amount === -inflow.amount.amount &&
    daysBetween(outflow.date, inflow.date) <= MAX_DAYS_APART
  );
}

function closestMatch(
  outflow: Transaction,
  candidates: readonly Transaction[],
): Transaction | undefined {
  let best: Transaction | undefined;
  for (const candidate of candidates) {
    if (!best || daysBetween(outflow.date, candidate.date) < daysBetween(outflow.date, best.date)) {
      best = candidate;
    }
  }
  return best;
}

function byDateThenId(a: Transaction, b: Transaction): number {
  return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
}

function amountKey(currency: string, amount: bigint): string {
  return `${currency} ${amount}`;
}

function pairKey(pair: TransferPair): string {
  return `${pair.outflowId}>${pair.inflowId}`;
}

export type CorrectionError =
  | { kind: "transaction_not_found"; transactionId: string }
  | { kind: "not_an_outflow_and_inflow" }
  | { kind: "already_paired"; transactionId: string };

export function checkCorrection(
  correction: TransferCorrection,
  context: { transactions: readonly Transaction[]; corrections: readonly TransferCorrection[] },
): Result<TransferCorrection, CorrectionError> {
  const outflow = context.transactions.find((t) => t.id === correction.outflowId);
  const inflow = context.transactions.find((t) => t.id === correction.inflowId);
  if (!outflow) {
    return err({ kind: "transaction_not_found", transactionId: correction.outflowId });
  }
  if (!inflow) {
    return err({ kind: "transaction_not_found", transactionId: correction.inflowId });
  }
  if (outflow.amount.amount >= 0n || inflow.amount.amount <= 0n) {
    return err({ kind: "not_an_outflow_and_inflow" });
  }

  if (correction.verdict === "confirmed") {
    const otherConfirmed = context.corrections.filter(
      (other) => other.verdict === "confirmed" && pairKey(other) !== pairKey(correction),
    );
    const taken = new Set(otherConfirmed.flatMap((other) => [other.outflowId, other.inflowId]));
    const reused = [correction.outflowId, correction.inflowId].find((id) => taken.has(id));
    if (reused !== undefined) {
      return err({ kind: "already_paired", transactionId: reused });
    }
  }
  return ok(correction);
}
