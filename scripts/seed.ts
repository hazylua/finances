import { seedSampleData } from "../src/fake-provider";
import { createDatabase } from "../src/shared/database";

const url = process.env["DATABASE_URL"];
if (!url) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env or export it.");
}

const db = createDatabase(url);
try {
  const connections = await seedSampleData(db);
  console.log(`Synced ${connections.length} sample connections from the fake provider`);
} finally {
  await db.$client.end();
}
