import { z } from "../shared/zod";

import { transactionFilterSchema } from "../transactions/ui";

export const REPORT_MEASURES = ["expenses", "income", "net"] as const;

export type ReportMeasure = (typeof REPORT_MEASURES)[number];

export const REPORT_GROUPINGS = [
  "category",
  "account",
  "institution",
  "merchant",
  "month",
] as const;

export type ReportGrouping = (typeof REPORT_GROUPINGS)[number];

export const REPORT_COMPARISONS = ["previous-period", "previous-year"] as const;

export type ReportComparison = (typeof REPORT_COMPARISONS)[number];

export const customReportSpecSchema = z
  .object({
    filter: transactionFilterSchema,
    measure: z.enum(REPORT_MEASURES),
    groupBy: z.enum(REPORT_GROUPINGS),
    compareWith: z.enum(REPORT_COMPARISONS).optional(),
  })
  .refine(
    (spec) =>
      spec.compareWith === undefined ||
      (spec.filter.from !== undefined &&
        spec.filter.to !== undefined &&
        spec.filter.from <= spec.filter.to),
    { message: "A comparison needs a start date and an end date", path: ["compareWith"] },
  );

export type CustomReportSpec = z.infer<typeof customReportSpecSchema>;

export const DEFAULT_REPORT_SPEC = {
  measure: "expenses",
  groupBy: "category",
} as const satisfies Omit<CustomReportSpec, "filter">;

export type SavedReport = {
  id: string;
  name: string;
  query: string;
  createdAt: Date;
};

export const saveReportInputSchema = z.object({
  name: z.string().trim().min(1, "Give the report a name").max(80),
  spec: customReportSpecSchema,
});

export type SaveReportInput = z.infer<typeof saveReportInputSchema>;
