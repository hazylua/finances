import { describe, expect, test } from "vitest";

import { groupByInstitution, isAllAccounts, toggleAccount, toggleInstitution } from "./selection";
import type { AccountOverview } from "./types";

function account(id: string, institutionId: string): AccountOverview {
  return {
    id,
    connectionId: "connection",
    externalId: id,
    name: id,
    kind: "checking",
    balance: { amount: 0n, currency: "BRL" },
    institution: { id: institutionId, name: institutionId.toUpperCase() },
    connectionStatus: "active",
  };
}

const accounts = [
  account("exemplo-checking", "exemplo"),
  account("modelo-checking", "modelo"),
  account("modelo-card", "modelo"),
];

describe("groupByInstitution", () => {
  test("groups accounts under their institution in arrival order", () => {
    expect(
      groupByInstitution(accounts).map((group) => [
        group.institution.id,
        group.accounts.map((a) => a.id),
      ]),
    ).toEqual([
      ["exemplo", ["exemplo-checking"]],
      ["modelo", ["modelo-checking", "modelo-card"]],
    ]);
  });
});

describe("source selection", () => {
  test("starts from every account", () => {
    expect(isAllAccounts({})).toBe(true);
  });

  test("toggles one account in and out", () => {
    const selected = toggleAccount({}, "modelo-card");

    expect(selected).toEqual({ accountIds: ["modelo-card"], institutionIds: undefined });
    expect(isAllAccounts(toggleAccount(selected, "modelo-card"))).toBe(true);
  });

  test("selecting an institution drops its accounts from the account list", () => {
    const selected = toggleInstitution(
      { accountIds: ["modelo-card", "exemplo-checking"] },
      "modelo",
      accounts,
    );

    expect(selected).toEqual({ accountIds: ["exemplo-checking"], institutionIds: ["modelo"] });
  });

  test("deselecting the last institution goes back to every account", () => {
    expect(
      isAllAccounts(toggleInstitution({ institutionIds: ["modelo"] }, "modelo", accounts)),
    ).toBe(true);
  });
});
