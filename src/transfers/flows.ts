import type { Database } from "../shared/database";
import { ok, type Result } from "../shared/result";
import { listTransactions } from "../transactions";
import { checkCorrection, type CorrectionError } from "./rules";
import { listTransferCorrections, saveTransferCorrection } from "./store";
import type { TransferCorrection } from "./types";

export function correctTransfer(
  db: Database,
  correction: TransferCorrection,
): Promise<Result<void, CorrectionError>> {
  return db.transaction(async (tx) => {
    const transactions = await listTransactions(tx, {
      ids: [correction.outflowId, correction.inflowId],
    });
    const corrections = await listTransferCorrections(tx);
    const checked = checkCorrection(correction, { transactions, corrections });
    if (!checked.ok) {
      return checked;
    }
    await saveTransferCorrection(tx, correction);
    return ok(undefined);
  });
}
