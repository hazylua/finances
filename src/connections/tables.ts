import { pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

import { institutions } from "../institutions";
import { CONNECTION_STATUSES } from "./types";

export const connectionStatus = pgEnum("connection_status", CONNECTION_STATUSES);

export const connections = pgTable(
  "connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => institutions.id),
    providerName: text("provider_name").notNull(),
    externalId: text("external_id").notNull(),
    status: connectionStatus("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.providerName, table.externalId)],
);
