import type { ReactNode } from "react";

import { Category, type CategorySeries } from "../shared/self";

const SERIES_COUNT = 6;

export function categorySeries(categoryId: string | null): number | null {
  if (categoryId === null) return null;
  let hash = 0;
  for (const char of categoryId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % SERIES_COUNT) + 1;
}

export function categorySeriesName(categoryId: string | null): CategorySeries {
  const series = categorySeries(categoryId);
  return series === null ? "none" : (`series-${series}` as CategorySeries);
}

export function CategoryName({
  categoryId,
  kind,
  children,
}: {
  categoryId: string | null;
  kind?: "dot" | "chip" | "pill" | undefined;
  children: ReactNode;
}) {
  return (
    <Category series={categorySeriesName(categoryId)} kind={kind}>
      {children}
    </Category>
  );
}
