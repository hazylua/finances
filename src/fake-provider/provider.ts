import type { ImportedAccount } from "../accounts";
import { err, ok } from "../shared/result";
import type { BankingProvider } from "../sync";
import type { ImportedTransaction } from "../transactions";

export type FakeConnectionData = {
  accounts: ImportedAccount[];
  transactions: ImportedTransaction[];
};

export type FakeDataset = ReadonlyMap<string, FakeConnectionData>;

export function createFakeProvider(dataset: FakeDataset): BankingProvider {
  return {
    fetchAccounts: (connectionExternalId) => {
      const data = dataset.get(connectionExternalId);
      return Promise.resolve(data ? ok(data.accounts) : err({ kind: "connection_not_found" }));
    },

    fetchTransactionChanges: ({ connectionExternalId, cursor }) => {
      const data = dataset.get(connectionExternalId);
      if (!data) {
        return Promise.resolve(err({ kind: "connection_not_found" }));
      }
      const alreadySeen = cursor === null ? 0 : Number(cursor);
      return Promise.resolve(
        ok({
          upserted: data.transactions.slice(alreadySeen),
          removals: { kind: "listed", externalIds: [] },
          cursor: String(data.transactions.length),
        }),
      );
    },
  };
}
