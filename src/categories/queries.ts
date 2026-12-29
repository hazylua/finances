import { queryOptions } from "@tanstack/react-query";
import { actions } from "astro:actions";

import type { Category } from "./types";

export const categoryKeys = { all: ["categories"] as const };

export function categoriesQuery() {
  return queryOptions({
    queryKey: categoryKeys.all,
    queryFn: () => actions.categories.list.orThrow(),
  });
}

export function createCategory(category: Omit<Category, "id">): Promise<Category> {
  return actions.categories.create.orThrow(category);
}
