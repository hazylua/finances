import { insertCategorizationRule, insertCategory } from "../categories";
import { upsertConnection, type Connection } from "../connections";
import { upsertInstitution } from "../institutions";
import type { Database } from "../shared/database";
import { syncConnection } from "../sync";
import { createFakeProvider } from "./provider";
import {
  BANCO_EXEMPLO_CONNECTION,
  BANCO_MODELO_CONNECTION,
  sampleCategories,
  sampleDataset,
} from "./sample-data";

export const FAKE_PROVIDER_NAME = "fake";

const SAMPLE_CONNECTIONS = [
  { institution: "Banco Exemplo", externalId: BANCO_EXEMPLO_CONNECTION },
  { institution: "Banco Modelo", externalId: BANCO_MODELO_CONNECTION },
];

export function addSampleConnections(db: Database): Promise<Connection[]> {
  return db.transaction(async (tx) => {
    const added: Connection[] = [];
    for (const { institution, externalId } of SAMPLE_CONNECTIONS) {
      const { id: institutionId } = await upsertInstitution(tx, institution);
      added.push(
        await upsertConnection(tx, { institutionId, providerName: FAKE_PROVIDER_NAME, externalId }),
      );
    }
    return added;
  });
}

export function addSampleCategories(db: Database): Promise<void> {
  return db.transaction(async (tx) => {
    for (const { name, kind, descriptionsContaining } of sampleCategories) {
      const category = await insertCategory(tx, { name, kind });
      if (!category.ok) {
        continue;
      }
      for (const descriptionContains of descriptionsContaining) {
        await insertCategorizationRule(tx, { categoryId: category.value.id, descriptionContains });
      }
    }
  });
}

export async function seedSampleData(db: Database): Promise<Connection[]> {
  const deps = {
    db,
    provider: async (name: string) =>
      name === FAKE_PROVIDER_NAME ? createFakeProvider(sampleDataset) : undefined,
    now: () => new Date(),
  };
  await addSampleCategories(db);
  const connections = await addSampleConnections(db);
  for (const connection of connections) {
    const result = await syncConnection(deps, connection.id);
    if (!result.ok) {
      throw new Error(`Syncing sample connection ${connection.externalId} failed`, {
        cause: result.error,
      });
    }
  }
  return connections;
}
