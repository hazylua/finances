import { defineAction } from "astro:actions";
import { z } from "../shared/zod";

import type { Database } from "../shared/database";
import { listAccounts } from "./store";

export function createAccountActions(db: Database) {
  return {
    list: defineAction({
      input: z.object({ connectionId: z.uuid().optional() }),
      handler: (filter) => listAccounts(db, filter),
    }),
  };
}
