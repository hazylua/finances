import { z } from "../shared/zod";

export const institutionSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
});

export type Institution = z.infer<typeof institutionSchema>;
