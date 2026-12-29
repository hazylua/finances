import { z } from "../shared/zod";

export const SYNC_INTERVAL_CHOICES = [15, 30, 60, 180, 360, 720, 1440] as const;

export const syncIntervalSchema = z.coerce
  .number()
  .int()
  .refine(
    (minutes) => (SYNC_INTERVAL_CHOICES as readonly number[]).includes(minutes),
    "Pick one of the listed intervals",
  );

export type ProviderSettings = {
  providerName: string;
  enabled: boolean;
  syncIntervalMinutes: number;
  options: Readonly<Record<string, string>>;
  hasSecret: boolean;
  updatedAt: Date;
};
