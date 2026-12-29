import { bigint, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { CATEGORY_KINDS } from "./types";

export const categoryKind = pgEnum("category_kind", CATEGORY_KINDS);

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  kind: categoryKind("kind").notNull(),
});

export const categorizationRules = pgTable("categorization_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  descriptionContains: text("description_contains").notNull(),
  position: bigint("position", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
