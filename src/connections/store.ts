import { and, asc, eq } from "drizzle-orm";

import { single, type Executor } from "../shared/database";
import { connections } from "./tables";
import type { Connection, ConnectionStatus } from "./types";

const columns = {
  id: connections.id,
  institutionId: connections.institutionId,
  providerName: connections.providerName,
  externalId: connections.externalId,
  status: connections.status,
};

export async function upsertConnection(
  db: Executor,
  input: Pick<Connection, "institutionId" | "providerName" | "externalId">,
): Promise<Connection> {
  return single(
    await db
      .insert(connections)
      .values(input)
      .onConflictDoUpdate({
        target: [connections.providerName, connections.externalId],
        set: { institutionId: input.institutionId },
      })
      .returning(columns),
  );
}

export async function findConnection(db: Executor, id: string): Promise<Connection | undefined> {
  const [row] = await db.select(columns).from(connections).where(eq(connections.id, id));
  return row;
}

export async function findConnectionByExternalId(
  db: Executor,
  key: Pick<Connection, "providerName" | "externalId">,
): Promise<Connection | undefined> {
  const [row] = await db
    .select(columns)
    .from(connections)
    .where(
      and(
        eq(connections.providerName, key.providerName),
        eq(connections.externalId, key.externalId),
      ),
    );
  return row;
}

export function listConnections(db: Executor): Promise<Connection[]> {
  return db.select(columns).from(connections).orderBy(asc(connections.createdAt));
}

export async function setConnectionStatus(
  db: Executor,
  id: string,
  status: ConnectionStatus,
): Promise<void> {
  await db.update(connections).set({ status }).where(eq(connections.id, id));
}

export async function setConnectionExternalId(
  db: Executor,
  id: string,
  externalId: string,
): Promise<void> {
  await db.update(connections).set({ externalId }).where(eq(connections.id, id));
}
