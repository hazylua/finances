import { asc, eq } from "drizzle-orm";

import { connections } from "../connections";
import { institutions } from "../institutions";
import { excluded, type Executor } from "../shared/database";
import { accounts } from "./tables";
import type { Account, AccountOverview, ImportedAccount } from "./types";

export async function upsertAccounts(
  db: Executor,
  connectionId: string,
  imported: readonly ImportedAccount[],
): Promise<Account[]> {
  if (imported.length === 0) {
    return [];
  }
  const rows = await db
    .insert(accounts)
    .values(
      imported.map((account) => ({
        connectionId,
        externalId: account.externalId,
        name: account.name,
        kind: account.kind,
        balanceAmount: account.balance.amount,
        currency: account.balance.currency,
      })),
    )
    .onConflictDoUpdate({
      target: [accounts.connectionId, accounts.externalId],
      set: {
        name: excluded(accounts.name),
        kind: excluded(accounts.kind),
        balanceAmount: excluded(accounts.balanceAmount),
        currency: excluded(accounts.currency),
      },
    })
    .returning();
  return rows.map(toAccount);
}

export async function listAccounts(
  db: Executor,
  filter: { connectionId?: string | undefined } = {},
): Promise<Account[]> {
  const rows = await db
    .select()
    .from(accounts)
    .where(
      filter.connectionId === undefined
        ? undefined
        : eq(accounts.connectionId, filter.connectionId),
    )
    .orderBy(asc(accounts.name), asc(accounts.id));
  return rows.map(toAccount);
}

export async function listAccountOverviews(db: Executor): Promise<AccountOverview[]> {
  const rows = await db
    .select({
      account: accounts,
      institution: { id: institutions.id, name: institutions.name },
      connectionStatus: connections.status,
    })
    .from(accounts)
    .innerJoin(connections, eq(accounts.connectionId, connections.id))
    .innerJoin(institutions, eq(connections.institutionId, institutions.id))
    .orderBy(asc(institutions.name), asc(accounts.name), asc(accounts.id));
  return rows.map(({ account, institution, connectionStatus }) => ({
    ...toAccount(account),
    institution,
    connectionStatus,
  }));
}

function toAccount({ balanceAmount, currency, ...row }: typeof accounts.$inferSelect): Account {
  return { ...row, balance: { amount: balanceAmount, currency } };
}
