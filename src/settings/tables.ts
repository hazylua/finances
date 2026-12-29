import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const providerSettings = pgTable("provider_settings", {
  providerName: text("provider_name").primaryKey(),
  enabled: boolean("enabled").notNull(),
  syncIntervalMinutes: integer("sync_interval_minutes").notNull(),
  options: jsonb("options").$type<Record<string, string>>().notNull(),
  sealedSecret: text("sealed_secret"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});
