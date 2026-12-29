import { SETTINGS_ENCRYPTION_KEY } from "astro:env/server";

import { listConnections, type ConnectionStatus } from "../connections";
import { createFakeProvider, FAKE_PROVIDER_NAME, sampleDataset } from "../fake-provider";
import { loadOrganizzeProvider, ORGANIZZE_PROVIDER_NAME } from "../organizze";
import { findProviderSettings, listProviderSettings } from "../settings";
import { t } from "../shared/i18n";
import { createSecretBox, type SecretBox } from "../shared/secret-box";
import {
  failedRunCause,
  findSyncHistory,
  SYNC_INTERVAL_MS,
  type BankingProvider,
  type SyncOutcome,
} from "../sync";
import { database } from "./database";

const PROVIDER_ICONS: Readonly<Record<string, string>> = {
  [ORGANIZZE_PROVIDER_NAME]: "🟢",
  [FAKE_PROVIDER_NAME]: "🧪",
};

export function providerLabel(name: string): string {
  switch (name) {
    case ORGANIZZE_PROVIDER_NAME:
      return t("providers.organizze");
    case FAKE_PROVIDER_NAME:
      return t("providers.sampleData");
    default:
      return name;
  }
}

export type ProviderOption = {
  name: string;
  label: string;
  icon: string;
  status: ConnectionStatus;
  syncedAt: Date | undefined;
  lastFailure: { outcome: FailedOutcome; cause: string } | undefined;
};

type FailedOutcome = Exclude<SyncOutcome, "synced">;

const STATUS_ORDER: readonly ConnectionStatus[] = ["active", "failing", "needs_reauthorization"];

let secretBoxPromise: Promise<SecretBox | undefined> | undefined;

export function secretBox(): Promise<SecretBox | undefined> {
  secretBoxPromise ??=
    SETTINGS_ENCRYPTION_KEY === undefined
      ? Promise.resolve(undefined)
      : createSecretBox(SETTINGS_ENCRYPTION_KEY);
  return secretBoxPromise;
}

export async function findProvider(name: string): Promise<BankingProvider | undefined> {
  switch (name) {
    case FAKE_PROVIDER_NAME:
      return createFakeProvider(sampleDataset);
    case ORGANIZZE_PROVIDER_NAME:
      return loadOrganizzeProvider(database, await secretBox(), { now: () => new Date() });
    default:
      return undefined;
  }
}

export async function syncIntervalFor(providerName: string): Promise<number | null> {
  const settings = await findProviderSettings(database, providerName);
  if (settings === undefined) {
    return SYNC_INTERVAL_MS;
  }
  return settings.enabled ? settings.syncIntervalMinutes * 60_000 : null;
}

export async function listSyncableProviders(): Promise<ProviderOption[]> {
  const [connections, settings] = await Promise.all([
    listConnections(database),
    listProviderSettings(database),
  ]);
  const disabled = new Set(settings.filter((s) => !s.enabled).map((s) => s.providerName));
  const names = [...new Set(connections.map((c) => c.providerName))].filter(
    (name) => !disabled.has(name),
  );
  return Promise.all(
    names.map(async (name) => {
      const own = connections.filter((c) => c.providerName === name);
      const histories = await Promise.all(own.map((c) => findSyncHistory(database, c.id)));
      const synced = histories.flatMap((h) =>
        h.latestSuccess ? [h.latestSuccess.finishedAt] : [],
      );
      const status = own
        .map((c) => c.status)
        .reduce((worst, next) =>
          STATUS_ORDER.indexOf(next) > STATUS_ORDER.indexOf(worst) ? next : worst,
        );
      const [lastFailure] = histories.flatMap(({ latest }) =>
        latest === undefined || latest.outcome === "synced"
          ? []
          : [
              {
                outcome: latest.outcome,
                cause: failedRunCause({ outcome: latest.outcome, detail: latest.detail }),
              },
            ],
      );
      return {
        name,
        label: providerLabel(name),
        icon: PROVIDER_ICONS[name] ?? "🏦",
        status,
        syncedAt:
          synced.length === 0 ? undefined : new Date(Math.min(...synced.map((d) => d.getTime()))),
        lastFailure,
      };
    }),
  );
}
