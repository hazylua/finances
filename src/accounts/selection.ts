import type { Institution } from "../institutions";
import type { AccountOverview } from "./types";

export type SourceSelection = {
  accountIds?: string[] | undefined;
  institutionIds?: string[] | undefined;
};

export function groupByInstitution(
  accounts: readonly AccountOverview[],
): { institution: Institution; accounts: AccountOverview[] }[] {
  const groups = new Map<string, { institution: Institution; accounts: AccountOverview[] }>();
  for (const account of accounts) {
    const group = groups.get(account.institution.id) ?? {
      institution: account.institution,
      accounts: [],
    };
    group.accounts.push(account);
    groups.set(account.institution.id, group);
  }
  return [...groups.values()];
}

export function toggleInstitution(
  selection: SourceSelection,
  institutionId: string,
  accounts: readonly AccountOverview[],
): SourceSelection {
  if (selection.institutionIds?.includes(institutionId)) {
    return normalize({
      ...selection,
      institutionIds: selection.institutionIds.filter((id) => id !== institutionId),
    });
  }
  const covered = new Set(
    accounts
      .filter((account) => account.institution.id === institutionId)
      .map((account) => account.id),
  );
  return normalize({
    accountIds: selection.accountIds?.filter((id) => !covered.has(id)),
    institutionIds: [...(selection.institutionIds ?? []), institutionId],
  });
}

export function toggleAccount(selection: SourceSelection, accountId: string): SourceSelection {
  const accountIds = selection.accountIds ?? [];
  return normalize({
    ...selection,
    accountIds: accountIds.includes(accountId)
      ? accountIds.filter((id) => id !== accountId)
      : [...accountIds, accountId],
  });
}

export function isAllAccounts(selection: SourceSelection): boolean {
  return selection.accountIds === undefined && selection.institutionIds === undefined;
}

function normalize(selection: SourceSelection): SourceSelection {
  return {
    accountIds: selection.accountIds?.length ? selection.accountIds : undefined,
    institutionIds: selection.institutionIds?.length ? selection.institutionIds : undefined,
  };
}
