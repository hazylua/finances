import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  notInArray,
  type SQL,
} from "drizzle-orm";

import type { LocalDate } from "../shared/dates";
import { excluded, inBatches, type Executor } from "../shared/database";
import { transactions } from "./tables";
import type { NewTransaction, Transaction } from "./types";

export type TransactionQuery = {
  ids?: readonly string[] | undefined;
  accountIds?: readonly string[] | undefined;
  from?: LocalDate | undefined;
  to?: LocalDate | undefined;
};

export async function upsertTransactions(
  db: Executor,
  rows: readonly NewTransaction[],
): Promise<{ id: string; externalId: string }[]> {
  const written: { id: string; externalId: string }[] = [];
  for (const batch of inBatches(rows)) {
    const result = await db
      .insert(transactions)
      .values(
        batch.map(({ amount, ...row }) => ({
          ...row,
          amount: amount.amount,
          currency: amount.currency,
        })),
      )
      .onConflictDoUpdate({
        target: [transactions.accountId, transactions.externalId],
        set: {
          amount: excluded(transactions.amount),
          currency: excluded(transactions.currency),
          date: excluded(transactions.date),
          postingDate: excluded(transactions.postingDate),
          description: excluded(transactions.description),
          counterparty: excluded(transactions.counterparty),
          status: excluded(transactions.status),
          providerTransfer: excluded(transactions.providerTransfer),
          syncedAt: excluded(transactions.syncedAt),
        },
      })
      .returning({ id: transactions.id, externalId: transactions.externalId });
    written.push(...result);
  }
  return written;
}

export async function deleteTransactions(
  db: Executor,
  target: { accountIds: readonly string[]; externalIds: readonly string[] },
): Promise<number> {
  if (target.accountIds.length === 0 || target.externalIds.length === 0) {
    return 0;
  }
  const deleted = await db
    .delete(transactions)
    .where(
      and(
        inArray(transactions.accountId, [...target.accountIds]),
        inArray(transactions.externalId, [...target.externalIds]),
      ),
    )
    .returning({ id: transactions.id });
  return deleted.length;
}

export async function deleteTransactionsMissingSince(
  db: Executor,
  target: { accountId: string; from: LocalDate; keep: readonly string[] },
): Promise<number> {
  const deleted = await db
    .delete(transactions)
    .where(
      and(
        eq(transactions.accountId, target.accountId),
        gte(transactions.date, target.from),
        notInArray(transactions.externalId, [...target.keep]),
      ),
    )
    .returning({ id: transactions.id });
  return deleted.length;
}

export async function listTransactions(
  db: Executor,
  filter: TransactionQuery = {},
): Promise<Transaction[]> {
  const conditions: SQL[] = [];
  if (filter.ids) conditions.push(inArray(transactions.id, [...filter.ids]));
  if (filter.accountIds) conditions.push(inArray(transactions.accountId, [...filter.accountIds]));
  if (filter.from) conditions.push(gte(transactions.date, filter.from));
  if (filter.to) conditions.push(lte(transactions.date, filter.to));

  const rows = await db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(desc(transactions.date), asc(transactions.id));
  return rows.map(toTransaction);
}

export async function listProviderTransferIds(db: Executor): Promise<string[]> {
  const rows = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.providerTransfer, true));
  return rows.map((row) => row.id);
}

export async function countTransactionsByCategory(db: Executor): Promise<Map<string, number>> {
  const rows = await db
    .select({ categoryId: transactions.categoryId, count: count() })
    .from(transactions)
    .where(isNotNull(transactions.categoryId))
    .groupBy(transactions.categoryId);
  return new Map(
    rows.flatMap((row) => (row.categoryId === null ? [] : [[row.categoryId, row.count] as const])),
  );
}

export async function setTransactionCategory(
  db: Executor,
  transactionId: string,
  categoryId: string | null,
): Promise<boolean> {
  const updated = await db
    .update(transactions)
    .set({ categoryId })
    .where(eq(transactions.id, transactionId))
    .returning({ id: transactions.id });
  return updated.length > 0;
}

function toTransaction({
  amount,
  currency,
  syncedAt: _syncedAt,
  providerTransfer: _providerTransfer,
  ...row
}: typeof transactions.$inferSelect): Transaction {
  return { ...row, amount: { amount, currency } };
}
