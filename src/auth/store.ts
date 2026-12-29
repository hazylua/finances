import { and, eq, gte, lt, lte } from "drizzle-orm";

import type { Executor } from "../shared/database";
import { sessions, signInAttempts } from "./tables";
import type { Session, SignInAttempt } from "./types";

export async function insertSession(db: Executor, session: Session): Promise<void> {
  await db.insert(sessions).values(session);
}

export async function findSession(db: Executor, tokenHash: string): Promise<Session | undefined> {
  const [row] = await db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash));
  return row;
}

export async function updateSessionExpiry(
  db: Executor,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  await db.update(sessions).set({ expiresAt }).where(eq(sessions.tokenHash, tokenHash));
}

export async function deleteSession(db: Executor, tokenHash: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function deleteExpiredSessions(db: Executor, now: Date): Promise<void> {
  await db.delete(sessions).where(lte(sessions.expiresAt, now));
}

export async function insertSignInAttempt(db: Executor, attempt: SignInAttempt): Promise<void> {
  await db.insert(signInAttempts).values(attempt);
}

export function listFailedSignIns(
  db: Executor,
  since: Date,
): Promise<Pick<SignInAttempt, "address" | "attemptedAt">[]> {
  return db
    .select({ address: signInAttempts.address, attemptedAt: signInAttempts.attemptedAt })
    .from(signInAttempts)
    .where(and(eq(signInAttempts.succeeded, false), gte(signInAttempts.attemptedAt, since)));
}

export async function deleteSignInAttemptsBefore(db: Executor, before: Date): Promise<void> {
  await db.delete(signInAttempts).where(lt(signInAttempts.attemptedAt, before));
}
