import { z } from "../shared/zod";

export const organizzeAccountSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.string(),
  archived: z.boolean(),
  created_at: z.string(),
});

export type OrganizzeAccount = z.infer<typeof organizzeAccountSchema>;

export const organizzeCreditCardSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  archived: z.boolean(),
});

export type OrganizzeCreditCard = z.infer<typeof organizzeCreditCardSchema>;

export const organizzeInvoiceSchema = z.object({
  id: z.number().int(),
  starting_date: z.iso.date(),
  closing_date: z.iso.date(),
  balance_cents: z.number().int(),
});

export type OrganizzeInvoice = z.infer<typeof organizzeInvoiceSchema>;

export const organizzeCategorySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  parent_id: z.number().int().nullable().optional(),
});

export type OrganizzeCategory = z.infer<typeof organizzeCategorySchema>;

export const organizzeTransactionSchema = z.object({
  id: z.number().int(),
  description: z.string().nullable(),
  date: z.iso.date(),
  paid: z.boolean(),
  amount_cents: z.number().int(),
  account_id: z.number().int().nullable(),
  account_type: z.string().nullable().optional(),
  credit_card_id: z.number().int().nullable().optional(),
  category_id: z.number().int().nullable().optional(),
  oposite_transaction_id: z.number().int().nullable().optional(),
  paid_credit_card_id: z.number().int().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export type OrganizzeTransaction = z.infer<typeof organizzeTransactionSchema>;
