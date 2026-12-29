import type { SyncDependencies } from "../sync";
import { database } from "./database";
import { findProvider, syncIntervalFor } from "./providers";

export const syncDependencies: SyncDependencies = {
  db: database,
  provider: findProvider,
  syncInterval: syncIntervalFor,
  now: () => new Date(),
};
