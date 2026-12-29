import { addMoney, zeroMoney, type Money } from "../shared/money";
import type { Account } from "./types";

export function netPosition(accounts: readonly Pick<Account, "balance">[]): Money[] {
  const totals = new Map<string, Money>();
  for (const { balance } of accounts) {
    totals.set(
      balance.currency,
      addMoney(totals.get(balance.currency) ?? zeroMoney(balance.currency), balance),
    );
  }
  return [...totals.values()].toSorted((a, b) => a.currency.localeCompare(b.currency));
}
