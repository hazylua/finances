import { asc } from "drizzle-orm";

import { single, type Executor } from "../shared/database";
import { institutions } from "./tables";
import type { Institution } from "./types";

export async function upsertInstitution(db: Executor, name: string): Promise<Institution> {
  return single(
    await db
      .insert(institutions)
      .values({ name })
      .onConflictDoUpdate({ target: institutions.name, set: { name } })
      .returning(),
  );
}

export function listInstitutions(db: Executor): Promise<Institution[]> {
  return db.select().from(institutions).orderBy(asc(institutions.name));
}
