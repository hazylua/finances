import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import {
  createSessionToken,
  hashSessionToken,
  insertSession,
  SESSION_LIFETIME_MS,
} from "../src/auth";
import { seedSampleData } from "../src/fake-provider";
import { createDatabase } from "../src/shared/database";
import { rebuildDatabase } from "../src/shared/test-database";
import { E2E_DATABASE_URL } from "./database";
import { SIGNED_IN_STATE } from "./signed-in";

export default async function setup(): Promise<void> {
  const db = createDatabase(E2E_DATABASE_URL);
  try {
    await rebuildDatabase(db);
    await seedSampleData(db);

    const token = createSessionToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
    await insertSession(db, { tokenHash: hashSessionToken(token), createdAt: now, expiresAt });
    await mkdir(dirname(SIGNED_IN_STATE), { recursive: true });
    await writeFile(
      SIGNED_IN_STATE,
      JSON.stringify({
        cookies: [
          {
            name: "__Secure-session",
            value: token,
            domain: "localhost",
            path: "/finances",
            expires: Math.floor(expiresAt.getTime() / 1000),
            httpOnly: true,
            secure: true,
            sameSite: "Strict",
          },
        ],
        origins: [],
      }),
    );
  } finally {
    await db.$client.end();
  }
}
