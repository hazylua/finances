import {
  listConnections,
  setConnectionExternalId,
  setConnectionStatus,
  upsertConnection,
} from "../connections";
import { upsertInstitution } from "../institutions";
import { findProviderSettings, findSealedSecret, upsertProviderSettings } from "../settings";
import type { Database } from "../shared/database";
import { err, ok, type Result } from "../shared/result";
import type { SecretBox } from "../shared/secret-box";
import type { BankingProvider } from "../sync";
import { createOrganizzeClient } from "./client";
import { createOrganizzeProvider, ORGANIZZE_PROVIDER_NAME } from "./provider";

const ORGANIZZE_INSTITUTION = "Organizze";

export type OrganizzeSettingsInput = {
  enabled: boolean;
  email: string;
  apiKey: string | undefined;
  syncIntervalMinutes: number;
};

export type OrganizzeSettingsError = "api_key_required" | "encryption_not_configured";

export async function saveOrganizzeSettings(
  db: Database,
  box: SecretBox | undefined,
  input: OrganizzeSettingsInput,
  now: Date,
): Promise<Result<void, OrganizzeSettingsError>> {
  if (input.apiKey !== undefined && box === undefined) {
    return err("encryption_not_configured");
  }
  if (
    input.enabled &&
    input.apiKey === undefined &&
    (await findSealedSecret(db, ORGANIZZE_PROVIDER_NAME)) === undefined
  ) {
    return err("api_key_required");
  }
  const sealedSecret =
    input.apiKey === undefined || box === undefined
      ? undefined
      : await box.seal(input.apiKey, ORGANIZZE_PROVIDER_NAME);

  await db.transaction(async (tx) => {
    await upsertProviderSettings(tx, {
      providerName: ORGANIZZE_PROVIDER_NAME,
      enabled: input.enabled,
      syncIntervalMinutes: input.syncIntervalMinutes,
      options: { email: input.email },
      updatedAt: now,
      ...(sealedSecret === undefined ? {} : { sealedSecret }),
    });
    if (!input.enabled) {
      return;
    }
    const existing = (await listConnections(tx)).find(
      (connection) => connection.providerName === ORGANIZZE_PROVIDER_NAME,
    );
    if (existing === undefined) {
      const { id: institutionId } = await upsertInstitution(tx, ORGANIZZE_INSTITUTION);
      await upsertConnection(tx, {
        institutionId,
        providerName: ORGANIZZE_PROVIDER_NAME,
        externalId: input.email,
      });
      return;
    }
    if (existing.externalId !== input.email) {
      await setConnectionExternalId(tx, existing.id, input.email);
    }
    await setConnectionStatus(tx, existing.id, "active");
  });
  return ok(undefined);
}

export async function loadOrganizzeProvider(
  db: Database,
  box: SecretBox | undefined,
  options: { now: () => Date; fetch?: typeof fetch; baseUrl?: string },
): Promise<BankingProvider | undefined> {
  const settings = await findProviderSettings(db, ORGANIZZE_PROVIDER_NAME);
  const email = settings?.options["email"];
  if (!settings?.enabled || email === undefined || box === undefined) {
    return undefined;
  }
  const sealed = await findSealedSecret(db, ORGANIZZE_PROVIDER_NAME);
  const apiKey = sealed === undefined ? undefined : await box.open(sealed, ORGANIZZE_PROVIDER_NAME);
  if (!apiKey?.ok) {
    return undefined;
  }
  const client = createOrganizzeClient(
    { email, apiKey: apiKey.value },
    {
      now: options.now,
      ...(options.fetch ? { fetch: options.fetch } : {}),
      ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
    },
  );
  return createOrganizzeProvider(client, { now: options.now });
}
