import { sql, type SQL } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Pool } from "pg";

export type Database = NodePgDatabase & { $client: Pool };

export type DatabaseTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type Executor = Database | DatabaseTransaction;

export function createDatabase(
  connectionString: string,
  options: { maxConnections?: number } = {},
): Database {
  return drizzle({ connection: { connectionString, max: options.maxConnections ?? 10 } });
}

export function single<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) {
    throw new Error("Expected the query to return a row");
  }
  return row;
}

export function inBatches<T>(rows: readonly T[], size = 1000): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < rows.length; start += size) {
    batches.push(rows.slice(start, start + size));
  }
  return batches;
}

export function excluded(column: PgColumn): SQL {
  return sql.raw(`excluded."${column.name}"`);
}

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

export function isUniqueViolation(error: unknown): boolean {
  return postgresErrorCode(error) === UNIQUE_VIOLATION;
}

export function isForeignKeyViolation(error: unknown): boolean {
  return postgresErrorCode(error) === FOREIGN_KEY_VIOLATION;
}

function postgresErrorCode(error: unknown): string | undefined {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string") {
      return current.code;
    }
  }
  return undefined;
}
