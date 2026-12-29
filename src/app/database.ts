import { AsyncLocalStorage } from "node:async_hooks";

import { env } from "cloudflare:workers";

import { createDatabase, type Database } from "../shared/database";

const requestDatabase = new AsyncLocalStorage<Database>();

export function withRequestDatabase<T>(work: () => Promise<T>): Promise<T> {
  // A Worker can't use I/O opened by another request, so each request gets its own client:
  // https://developers.cloudflare.com/workers/observability/errors/#cannot-perform-io-on-behalf-of-a-different-request
  return requestDatabase.run(
    createDatabase(env.HYPERDRIVE.connectionString, { maxConnections: 5 }),
    work,
  );
}

export const database: Database = new Proxy({} as Database, {
  get(_target, property) {
    const current = requestDatabase.getStore();
    if (current === undefined) {
      throw new Error("The database was used outside withRequestDatabase");
    }
    const value: unknown = Reflect.get(current, property, current);
    return typeof value === "function" ? value.bind(current) : value;
  },
});
