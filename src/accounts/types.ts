import { z } from "../shared/zod";

import type { ConnectionStatus } from "../connections";
import type { Institution } from "../institutions";
import { moneySchema } from "../shared/money";

export const ACCOUNT_KINDS = ["checking", "savings", "credit_card", "investment"] as const;

export const accountKindSchema = z.enum(ACCOUNT_KINDS);

export type AccountKind = z.infer<typeof accountKindSchema>;

export const importedAccountSchema = z.object({
  externalId: z.string().min(1),
  name: z.string().trim().min(1),
  kind: accountKindSchema,
  balance: moneySchema,
});

export type ImportedAccount = z.infer<typeof importedAccountSchema>;

export const accountSchema = importedAccountSchema.extend({
  id: z.uuid(),
  connectionId: z.uuid(),
});

export type Account = z.infer<typeof accountSchema>;

export type AccountOverview = Account & {
  institution: Institution;
  connectionStatus: ConnectionStatus;
};
