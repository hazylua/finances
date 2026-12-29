import { actions } from "astro:actions";

export function categorizeTransaction(input: {
  transactionId: string;
  categoryId: string | null;
}): Promise<void> {
  return actions.transactions.categorize.orThrow(input);
}

export function markTransactionAsRefund(input: {
  transactionId: string;
}): Promise<{ categoryId: string }> {
  return actions.transactions.markAsRefund.orThrow(input);
}
