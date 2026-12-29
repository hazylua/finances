import { z } from "../shared/zod";

export const CONNECTION_STATUSES = ["active", "needs_reauthorization", "failing"] as const;

export const connectionStatusSchema = z.enum(CONNECTION_STATUSES);

export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;

export const connectionSchema = z.object({
  id: z.uuid(),
  institutionId: z.uuid(),
  providerName: z.string().min(1),
  externalId: z.string().min(1),
  status: connectionStatusSchema,
});

export type Connection = z.infer<typeof connectionSchema>;
