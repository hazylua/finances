import { findCategory, listCategories } from "../categories";
import type { Database } from "../shared/database";
import { err, ok, type Result } from "../shared/result";
import { findRefundedPurchase, REFUND_WINDOW_DAYS } from "./rules";
import { listTransactions, setTransactionCategory } from "./store";

export type CategorizeError = { kind: "transaction_not_found" } | { kind: "category_not_found" };

export function categorizeTransaction(
  db: Database,
  request: { transactionId: string; categoryId: string | null },
): Promise<Result<void, CategorizeError>> {
  return db.transaction(async (tx) => {
    if (request.categoryId !== null && !(await findCategory(tx, request.categoryId))) {
      return err({ kind: "category_not_found" });
    }
    const updated = await setTransactionCategory(tx, request.transactionId, request.categoryId);
    return updated ? ok(undefined) : err({ kind: "transaction_not_found" });
  });
}

export type RefundError =
  | { kind: "transaction_not_found" }
  | { kind: "not_money_in" }
  | { kind: "no_purchase_found" };

export function markAsRefund(
  db: Database,
  transactionId: string,
): Promise<Result<{ categoryId: string }, RefundError>> {
  return db.transaction(async (tx) => {
    const [refund] = await listTransactions(tx, { ids: [transactionId] });
    if (refund === undefined) return err({ kind: "transaction_not_found" });
    if (refund.amount.amount <= 0n) return err({ kind: "not_money_in" });
    const from = new Date(Date.parse(refund.date) - REFUND_WINDOW_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const [candidates, categories] = await Promise.all([
      listTransactions(tx, { from, to: refund.date }),
      listCategories(tx),
    ]);
    const purchase = findRefundedPurchase(
      refund,
      candidates,
      new Map(categories.map((category) => [category.id, category.kind])),
    );
    if (purchase === undefined || purchase.categoryId === null) {
      return err({ kind: "no_purchase_found" });
    }
    await setTransactionCategory(tx, refund.id, purchase.categoryId);
    return ok({ categoryId: purchase.categoryId });
  });
}
