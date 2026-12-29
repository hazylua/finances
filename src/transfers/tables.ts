import { pgEnum, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";

import { transactions } from "../transactions";
import { TRANSFER_VERDICTS } from "./types";

export const transferVerdict = pgEnum("transfer_verdict", TRANSFER_VERDICTS);

export const transferCorrections = pgTable(
  "transfer_corrections",
  {
    outflowId: uuid("outflow_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    inflowId: uuid("inflow_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    verdict: transferVerdict("verdict").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.outflowId, table.inflowId] })],
);
