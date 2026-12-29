import { z } from "../shared/zod";

export const transferPairSchema = z.object({
  outflowId: z.uuid(),
  inflowId: z.uuid(),
});

export type TransferPair = z.infer<typeof transferPairSchema>;

export const TRANSFER_VERDICTS = ["confirmed", "rejected"] as const;

export const transferCorrectionSchema = transferPairSchema.extend({
  verdict: z.enum(TRANSFER_VERDICTS),
});

export type TransferCorrection = z.infer<typeof transferCorrectionSchema>;
