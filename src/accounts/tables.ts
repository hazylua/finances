import { bigint, char, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";

import { connections } from "../connections";
import { ACCOUNT_KINDS } from "./types";

export const accountKind = pgEnum("account_kind", ACCOUNT_KINDS);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id),
    externalId: text("external_id").notNull(),
    name: text("name").notNull(),
    kind: accountKind("kind").notNull(),
    balanceAmount: bigint("balance_amount", { mode: "bigint" }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
  },
  (table) => [unique().on(table.connectionId, table.externalId)],
);
