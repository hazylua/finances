import { eq } from "drizzle-orm";

import type { Executor } from "../shared/database";
import { providerSettings } from "./tables";
import type { ProviderSettings } from "./types";

type Row = typeof providerSettings.$inferSelect;

function toSettings(row: Row): ProviderSettings {
  return {
    providerName: row.providerName,
    enabled: row.enabled,
    syncIntervalMinutes: row.syncIntervalMinutes,
    options: row.options,
    hasSecret: row.sealedSecret !== null,
    updatedAt: row.updatedAt,
  };
}

export async function findProviderSettings(
  db: Executor,
  providerName: string,
): Promise<ProviderSettings | undefined> {
  const [row] = await db
    .select()
    .from(providerSettings)
    .where(eq(providerSettings.providerName, providerName));
  return row === undefined ? undefined : toSettings(row);
}

export async function listProviderSettings(db: Executor): Promise<ProviderSettings[]> {
  return (await db.select().from(providerSettings)).map(toSettings);
}

export async function findSealedSecret(
  db: Executor,
  providerName: string,
): Promise<string | undefined> {
  const [row] = await db
    .select({ sealedSecret: providerSettings.sealedSecret })
    .from(providerSettings)
    .where(eq(providerSettings.providerName, providerName));
  return row?.sealedSecret ?? undefined;
}

export async function upsertProviderSettings(
  db: Executor,
  input: Omit<ProviderSettings, "hasSecret"> & { sealedSecret?: string | null },
): Promise<void> {
  const { sealedSecret, ...values } = input;
  const secret = sealedSecret === undefined ? {} : { sealedSecret };
  await db
    .insert(providerSettings)
    .values({ ...values, ...secret })
    .onConflictDoUpdate({ target: providerSettings.providerName, set: { ...values, ...secret } });
}
