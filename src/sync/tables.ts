import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { connections } from "../connections";
import { transactions } from "../transactions";
import { SYNC_OUTCOMES } from "./types";

export const syncOutcome = pgEnum("sync_outcome", SYNC_OUTCOMES);

export const syncRuns = pgTable(
  "sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
    outcome: syncOutcome("outcome").notNull(),
    detail: text("detail"),
    cursor: text("cursor"),
    accountsUpserted: integer("accounts_upserted").notNull().default(0),
    transactionsUpserted: integer("transactions_upserted").notNull().default(0),
    transactionsRemoved: integer("transactions_removed").notNull().default(0),
    retryAt: timestamp("retry_at", { withTimezone: true }),
  },
  (table) => [index().on(table.connectionId, table.finishedAt)],
);

export const transactionPayloads = pgTable("transaction_payloads", {
  transactionId: uuid("transaction_id")
    .primaryKey()
    .references(() => transactions.id, { onDelete: "cascade" }),
  payload: jsonb("payload").$type<unknown>().notNull(),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull(),
});
