import type { AccountKind, ImportedAccount } from "../accounts";
import type { CategoryKind } from "../categories";
import type { LocalDate } from "../shared/dates";
import type { ImportedTransaction } from "../transactions";
import type {
  OrganizzeAccount,
  OrganizzeCategory,
  OrganizzeCreditCard,
  OrganizzeInvoice,
  OrganizzeTransaction,
} from "./schemas";

export const ORGANIZZE_CURRENCY = "BRL";

export function accountExternalId(accountId: number): string {
  return `account:${accountId}`;
}

export function creditCardExternalId(creditCardId: number): string {
  return `card:${creditCardId}`;
}

const ACCOUNT_KINDS: Readonly<Record<string, AccountKind>> = {
  checking: "checking",
  savings: "savings",
  credit_card: "credit_card",
};

export function toImportedAccount(
  account: OrganizzeAccount,
  balanceCents: number,
): ImportedAccount {
  return {
    externalId: accountExternalId(account.id),
    name: account.name,
    kind: ACCOUNT_KINDS[account.type] ?? "checking",
    balance: { amount: BigInt(balanceCents), currency: ORGANIZZE_CURRENCY },
  };
}

export function accountBalance(
  accountId: number,
  transactions: readonly OrganizzeTransaction[],
  today: LocalDate,
): number {
  let cents = 0;
  for (const transaction of transactions) {
    if (
      transaction.paid &&
      transaction.date <= today &&
      transaction.account_id === accountId &&
      transaction.account_type !== "CreditCard" &&
      transaction.credit_card_id == null
    ) {
      cents += transaction.amount_cents;
    }
  }
  return cents;
}

export type ProviderCategory = { name: string; kind: CategoryKind };

export function categoriesById(
  categories: readonly OrganizzeCategory[],
  transactions: readonly OrganizzeTransaction[],
): Map<number, ProviderCategory> {
  const net = new Map<number, number>();
  for (const transaction of transactions) {
    if (transaction.category_id != null) {
      net.set(
        transaction.category_id,
        (net.get(transaction.category_id) ?? 0) + transaction.amount_cents,
      );
    }
  }
  const result = new Map<number, ProviderCategory>();
  for (const category of categories) {
    const cents = net.get(category.id);
    const name = category.name.trim();
    if (cents !== undefined && name !== "") {
      result.set(category.id, { name, kind: cents < 0 ? "expense" : "income" });
    }
  }
  return result;
}

export function currentInvoice(
  invoices: readonly OrganizzeInvoice[],
  today: LocalDate,
): OrganizzeInvoice | undefined {
  return invoices.find(
    (invoice) => invoice.starting_date <= today && today <= invoice.closing_date,
  );
}

export function toImportedCreditCard(
  card: OrganizzeCreditCard,
  invoice: OrganizzeInvoice | undefined,
): ImportedAccount {
  const owed = invoice === undefined ? 0 : Math.abs(invoice.balance_cents);
  return {
    externalId: creditCardExternalId(card.id),
    name: card.name,
    kind: "credit_card",
    balance: { amount: -BigInt(owed), currency: ORGANIZZE_CURRENCY },
  };
}

export function toImportedTransaction(
  transaction: OrganizzeTransaction,
): ImportedTransaction | undefined {
  const accountId =
    transaction.credit_card_id != null
      ? creditCardExternalId(transaction.credit_card_id)
      : transaction.account_id != null
        ? accountExternalId(transaction.account_id)
        : undefined;
  if (accountId === undefined) {
    return undefined;
  }
  return {
    externalId: String(transaction.id),
    accountExternalId: accountId,
    amount: { amount: BigInt(transaction.amount_cents), currency: ORGANIZZE_CURRENCY },
    date: transaction.date,
    postingDate: transaction.paid ? transaction.date : null,
    description: transaction.description?.trim() ?? "",
    counterparty: null,
    status: transaction.paid ? "posted" : "pending",
    transfer: transaction.oposite_transaction_id != null || transaction.paid_credit_card_id != null,
  };
}
