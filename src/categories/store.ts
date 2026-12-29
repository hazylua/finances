import { asc, eq, inArray } from "drizzle-orm";

import { isForeignKeyViolation, type Executor } from "../shared/database";
import { err, ok, type Result } from "../shared/result";
import { categories, categorizationRules } from "./tables";
import type { CategorizationRule, Category } from "./types";

export async function insertCategory(
  db: Executor,
  input: Omit<Category, "id">,
): Promise<Result<Category, { kind: "name_taken" }>> {
  const [row] = await db
    .insert(categories)
    .values(input)
    .onConflictDoNothing({ target: categories.name })
    .returning();
  return row ? ok(row) : err({ kind: "name_taken" });
}

export async function ensureCategories(
  db: Executor,
  wanted: readonly Omit<Category, "id">[],
): Promise<Map<string, string>> {
  if (wanted.length === 0) {
    return new Map();
  }
  await db
    .insert(categories)
    .values([...wanted])
    .onConflictDoNothing({ target: categories.name });
  const rows = await db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(
      inArray(
        categories.name,
        wanted.map((category) => category.name),
      ),
    );
  return new Map(rows.map((row) => [row.name, row.id]));
}

export async function findCategory(db: Executor, id: string): Promise<Category | undefined> {
  const [row] = await db.select().from(categories).where(eq(categories.id, id));
  return row;
}

export function listCategories(db: Executor): Promise<Category[]> {
  return db.select().from(categories).orderBy(asc(categories.name));
}

export async function insertCategorizationRule(
  db: Executor,
  rule: CategorizationRule,
): Promise<Result<CategorizationRule, { kind: "category_not_found" }>> {
  try {
    await db.insert(categorizationRules).values(rule);
    return ok(rule);
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return err({ kind: "category_not_found" });
    }
    throw error;
  }
}

export function listCategorizationRules(db: Executor): Promise<CategorizationRule[]> {
  return db
    .select({
      categoryId: categorizationRules.categoryId,
      descriptionContains: categorizationRules.descriptionContains,
    })
    .from(categorizationRules)
    .orderBy(asc(categorizationRules.position));
}
