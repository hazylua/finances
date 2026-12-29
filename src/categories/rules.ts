import { foldForMatching } from "../shared/text";
import type { CategorizationRule } from "./types";

export function suggestCategory(
  description: string,
  rules: readonly CategorizationRule[],
): string | null {
  const text = foldForMatching(description);
  const rule = rules.find((candidate) =>
    text.includes(foldForMatching(candidate.descriptionContains)),
  );
  return rule?.categoryId ?? null;
}
