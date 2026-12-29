import { z } from "../shared/zod";

export const CATEGORY_KINDS = ["income", "expense"] as const;

export const categoryKindSchema = z.enum(CATEGORY_KINDS);

export type CategoryKind = z.infer<typeof categoryKindSchema>;

export const categorySchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1),
  kind: categoryKindSchema,
});

export type Category = z.infer<typeof categorySchema>;

export const categorizationRuleSchema = z.object({
  categoryId: z.uuid(),
  descriptionContains: z.string().trim().min(1),
});

export type CategorizationRule = z.infer<typeof categorizationRuleSchema>;
