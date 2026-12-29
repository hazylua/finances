import { defineAction } from "astro:actions";

import type { Database } from "../shared/database";
import { listConnections } from "./store";

export function createConnectionActions(db: Database) {
  return {
    list: defineAction({ handler: () => listConnections(db) }),
  };
}
