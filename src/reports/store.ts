import { asc, eq } from "drizzle-orm";

import type { Executor } from "../shared/database";
import { err, ok, type Result } from "../shared/result";
import { savedReports } from "./tables";
import type { SavedReport } from "./types";

export async function insertSavedReport(
  db: Executor,
  input: Pick<SavedReport, "name" | "query">,
): Promise<Result<SavedReport, { kind: "name_taken" }>> {
  const [row] = await db
    .insert(savedReports)
    .values(input)
    .onConflictDoNothing({ target: savedReports.name })
    .returning();
  return row ? ok(row) : err({ kind: "name_taken" });
}

export function listSavedReports(db: Executor): Promise<SavedReport[]> {
  return db.select().from(savedReports).orderBy(asc(savedReports.name));
}

export async function deleteSavedReport(db: Executor, id: string): Promise<boolean> {
  const deleted = await db
    .delete(savedReports)
    .where(eq(savedReports.id, id))
    .returning({ id: savedReports.id });
  return deleted.length > 0;
}
