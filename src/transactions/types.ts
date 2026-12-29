import { z } from "../shared/zod";

import { localDateSchema } from "../shared/dates";
import { DECIMAL_AMOUNT_PATTERN, moneySchema } from "../shared/money";

export const TRANSACTION_STATUSES = ["pending", "posted"] as const;

export const transactionStatusSchema = z.enum(TRANSACTION_STATUSES);

export type TransactionStatus = z.infer<typeof transactionStatusSchema>;

export const importedTransactionSchema = z.object({
  externalId: z.string().min(1),
  accountExternalId: z.string().min(1),
  amount: moneySchema,
  date: localDateSchema,
  postingDate: localDateSchema.nullable(),
  description: z.string(),
  counterparty: z.string().nullable(),
  status: transactionStatusSchema,
  transfer: z.boolean().optional(),
});

export type ImportedTransaction = z.infer<typeof importedTransactionSchema>;

export const transactionSchema = importedTransactionSchema
  .omit({ accountExternalId: true, transfer: true })
  .extend({
    id: z.uuid(),
    accountId: z.uuid(),
    categoryId: z.uuid().nullable(),
  });

export type Transaction = z.infer<typeof transactionSchema>;

export type NewTransaction = Omit<Transaction, "id"> & {
  syncedAt: Date;
  providerTransfer: boolean;
};

export const TRANSACTION_KINDS = ["income", "expense", "transfer"] as const;

export const transactionKindSchema = z.enum(TRANSACTION_KINDS);

export type TransactionKind = z.infer<typeof transactionKindSchema>;

const amountBoundSchema = z
  .string()
  .trim()
  .regex(DECIMAL_AMOUNT_PATTERN, "Expected an amount such as 50 or 50,00");

export const transactionFilterSchema = z.object({
  from: localDateSchema.optional(),
  to: localDateSchema.optional(),
  accountIds: z.array(z.uuid()).optional(),
  institutionIds: z.array(z.uuid()).optional(),
  categoryIds: z.array(z.uuid().nullable()).optional(),
  kinds: z.array(transactionKindSchema).optional(),
  search: z.string().trim().min(1).optional(),
  minAmount: amountBoundSchema.optional(),
  maxAmount: amountBoundSchema.optional(),
});

export type TransactionFilter = z.infer<typeof transactionFilterSchema>;

export const TRANSACTION_SORT_COLUMNS = [
  "date",
  "description",
  "account",
  "kind",
  "status",
  "amount",
] as const;

export const transactionSortSchema = z.object({
  column: z.enum(TRANSACTION_SORT_COLUMNS),
  direction: z.enum(["asc", "desc"]),
});

export type TransactionSort = z.infer<typeof transactionSortSchema>;

export const TRANSACTION_PAGE_SIZES = [25, 50, 100] as const;

export type TransactionPageSize = (typeof TRANSACTION_PAGE_SIZES)[number];

export const transactionPageRequestSchema = z.object({
  filter: transactionFilterSchema,
  sort: transactionSortSchema.optional(),
  pageIndex: z.number().int().min(0),
  pageSize: z.literal(TRANSACTION_PAGE_SIZES),
});

export type TransactionPageRequest = z.infer<typeof transactionPageRequestSchema>;
