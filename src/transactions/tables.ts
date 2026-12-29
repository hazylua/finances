import {
  bigint,
  boolean,
  char,
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { accounts } from "../accounts";
import { categories } from "../categories";
import { TRANSACTION_STATUSES } from "./types";

export const transactionStatus = pgEnum("transaction_status", TRANSACTION_STATUSES);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id),
    externalId: text("external_id").notNull(),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    postingDate: date("posting_date", { mode: "string" }),
    description: text("description").notNull(),
    counterparty: text("counterparty"),
    status: transactionStatus("status").notNull(),
    providerTransfer: boolean("provider_transfer").notNull().default(false),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull(),
  },
  (table) => [unique().on(table.accountId, table.externalId), index().on(table.date)],
);
