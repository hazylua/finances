import { sql } from "drizzle-orm";

import type { Executor } from "../shared/database";
import { transferCorrections } from "./tables";
import type { TransferCorrection } from "./types";

export async function saveTransferCorrection(
  db: Executor,
  correction: TransferCorrection,
): Promise<void> {
  await db
    .insert(transferCorrections)
    .values(correction)
    .onConflictDoUpdate({
      target: [transferCorrections.outflowId, transferCorrections.inflowId],
      set: { verdict: correction.verdict, updatedAt: sql`now()` },
    });
}

export function listTransferCorrections(db: Executor): Promise<TransferCorrection[]> {
  return db
    .select({
      outflowId: transferCorrections.outflowId,
      inflowId: transferCorrections.inflowId,
      verdict: transferCorrections.verdict,
    })
    .from(transferCorrections);
}
