import { and, desc, eq, gt, sql } from "drizzle-orm";

import { excluded, inBatches, type DatabaseTransaction, type Executor } from "../shared/database";
import { syncRuns, transactionPayloads } from "./tables";
import type { SyncRun } from "./types";

export async function insertSyncRun(db: Executor, run: Omit<SyncRun, "id">): Promise<void> {
  await db.insert(syncRuns).values(run);
}

export async function findLatestCursor(db: Executor, connectionId: string): Promise<string | null> {
  return (await findLatestRun(db, connectionId, { successfulOnly: true }))?.cursor ?? null;
}

export async function lockConnectionSyncs(
  tx: DatabaseTransaction,
  connectionId: string,
): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${connectionId}, 0))`);
}

export async function hasSuccessfulRunStartedAfter(
  db: Executor,
  connectionId: string,
  startedAt: Date,
): Promise<boolean> {
  const [row] = await db
    .select({ id: syncRuns.id })
    .from(syncRuns)
    .where(
      and(
        eq(syncRuns.connectionId, connectionId),
        eq(syncRuns.outcome, "synced"),
        gt(syncRuns.startedAt, startedAt),
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function findSyncHistory(
  db: Executor,
  connectionId: string,
): Promise<{ latest: SyncRun | undefined; latestSuccess: SyncRun | undefined }> {
  const [latest, latestSuccess] = await Promise.all([
    findLatestRun(db, connectionId, { successfulOnly: false }),
    findLatestRun(db, connectionId, { successfulOnly: true }),
  ]);
  return { latest, latestSuccess };
}

export function listSyncRuns(db: Executor, connectionId: string): Promise<SyncRun[]> {
  return db
    .select()
    .from(syncRuns)
    .where(eq(syncRuns.connectionId, connectionId))
    .orderBy(desc(syncRuns.finishedAt));
}

export async function upsertTransactionPayloads(
  db: Executor,
  rows: readonly { transactionId: string; payload: unknown; syncedAt: Date }[],
): Promise<void> {
  for (const batch of inBatches(rows)) {
    await db
      .insert(transactionPayloads)
      .values([...batch])
      .onConflictDoUpdate({
        target: transactionPayloads.transactionId,
        set: {
          payload: excluded(transactionPayloads.payload),
          syncedAt: excluded(transactionPayloads.syncedAt),
        },
      });
  }
}

async function findLatestRun(
  db: Executor,
  connectionId: string,
  { successfulOnly }: { successfulOnly: boolean },
): Promise<SyncRun | undefined> {
  const [row] = await db
    .select()
    .from(syncRuns)
    .where(
      and(
        eq(syncRuns.connectionId, connectionId),
        successfulOnly ? eq(syncRuns.outcome, "synced") : undefined,
      ),
    )
    .orderBy(desc(syncRuns.finishedAt))
    .limit(1);
  return row;
}
