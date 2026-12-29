import { z } from "../shared/zod";

import type { ImportedAccount } from "../accounts";
import { addDays, addMonths, REPORTING_TIME_ZONE, todayIn, type LocalDate } from "../shared/dates";
import { err, ok, type Result } from "../shared/result";
import type { BankingProvider, ProviderError } from "../sync";
import type { ImportedTransaction } from "../transactions";
import type { OrganizzeClient } from "./client";
import {
  accountBalance,
  categoriesById,
  currentInvoice,
  toImportedAccount,
  toImportedCreditCard,
  toImportedTransaction,
  type ProviderCategory,
} from "./mapping";
import {
  organizzeAccountSchema,
  organizzeCategorySchema,
  organizzeCreditCardSchema,
  organizzeInvoiceSchema,
  organizzeTransactionSchema,
} from "./schemas";

export const ORGANIZZE_PROVIDER_NAME = "organizze";

export const FIRST_SYNC_MONTHS = 24;

export const RESYNC_WINDOW_DAYS = 90;

const MONTHS_PER_REQUEST = 12;

type Transactions = z.infer<typeof organizzeTransactionSchema>[];

export function createOrganizzeProvider(
  client: OrganizzeClient,
  options: { now: () => Date },
): BankingProvider {
  const today = () => todayIn(REPORTING_TIME_ZONE, options.now());

  async function transactionsBetween(
    from: LocalDate,
    to: LocalDate,
    params: Readonly<Record<string, string>> = {},
  ): Promise<Result<Transactions, ProviderError>> {
    const all: Transactions = [];
    let start = from;
    while (start <= to) {
      const next = `${addMonths(start.slice(0, 7), MONTHS_PER_REQUEST)}-01`;
      const end = addDays(next, -1) < to ? addDays(next, -1) : to;
      const page = await client.getAllPages("/transactions", organizzeTransactionSchema, {
        ...params,
        start_date: start,
        end_date: end,
      });
      if (!page.ok) {
        return page;
      }
      // Organizze widens the window to whole months: https://github.com/organizze/api-doc
      all.push(...page.value.filter((t) => start <= t.date && t.date <= end));
      start = next;
    }
    return ok(all);
  }

  return {
    async fetchAccounts() {
      const date = today();
      const accounts = await client.get("/accounts", z.array(organizzeAccountSchema));
      if (!accounts.ok) {
        return accounts;
      }
      const cards = await client.get("/credit_cards", z.array(organizzeCreditCardSchema));
      if (!cards.ok) {
        return cards;
      }

      const imported: ImportedAccount[] = [];
      for (const account of accounts.value.filter((a) => !a.archived && a.type !== "credit_card")) {
        const opened = account.created_at.slice(0, 10);
        const history = await transactionsBetween(opened < date ? opened : date, date, {
          account_id: String(account.id),
        });
        if (!history.ok) {
          return history;
        }
        imported.push(toImportedAccount(account, accountBalance(account.id, history.value, date)));
      }
      for (const card of cards.value.filter((c) => !c.archived)) {
        const invoices = await client.get(
          `/credit_cards/${card.id}/invoices`,
          z.array(organizzeInvoiceSchema),
          { start_date: addDays(date, -45), end_date: addDays(date, 45) },
        );
        if (!invoices.ok) {
          return invoices;
        }
        imported.push(toImportedCreditCard(card, currentInvoice(invoices.value, date)));
      }
      return ok(imported);
    },

    async fetchTransactionChanges({ cursor }) {
      const to = today();
      const from =
        cursor === null
          ? `${addMonths(to.slice(0, 7), -FIRST_SYNC_MONTHS)}-01`
          : addDays(to, -RESYNC_WINDOW_DAYS);
      const fetched = await transactionsBetween(from, to);
      if (!fetched.ok) {
        return err(fetched.error);
      }
      const categories = await client.get("/categories", z.array(organizzeCategorySchema));
      if (!categories.ok) {
        return err(categories.error);
      }
      const categoryById = categoriesById(categories.value, fetched.value);
      const upserted: ImportedTransaction[] = [];
      const payloads = new Map<string, unknown>();
      const categoryByExternalId = new Map<string, ProviderCategory>();
      for (const transaction of fetched.value) {
        const imported = toImportedTransaction(transaction);
        if (imported !== undefined) {
          upserted.push(imported);
          payloads.set(imported.externalId, transaction);
          const category =
            transaction.category_id == null ? undefined : categoryById.get(transaction.category_id);
          if (category !== undefined) {
            categoryByExternalId.set(imported.externalId, category);
          }
        }
      }
      return ok({
        upserted,
        removals: { kind: "missing_since", from },
        cursor: to,
        payloads,
        categories: categoryByExternalId,
      });
    },
  };
}
