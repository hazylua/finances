import { createTestDatabase, rebuildDatabase } from "./src/shared/test-database";

export default async function setup(): Promise<void> {
  const db = createTestDatabase();
  try {
    await rebuildDatabase(db);
  } finally {
    await db.$client.end();
  }
}
