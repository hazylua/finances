import { queryOptions } from "@tanstack/react-query";
import { actions } from "astro:actions";

import type { TransactionFilter, TransactionPageRequest } from "../transactions/ui";
import type { CustomReportSpec, SavedReport, SaveReportInput } from "./types";

export const reportKeys = {
  all: ["reports"] as const,
  transactionPages: ["reports", "transactions"] as const,
  transactionPage: (request: TransactionPageRequest) =>
    ["reports", "transactions", request] as const,
  cashFlow: (filter: TransactionFilter) => ["reports", "cashFlow", filter] as const,
  custom: (spec: CustomReportSpec) => ["reports", "custom", spec] as const,
};

export function transactionPageQuery(request: TransactionPageRequest) {
  return queryOptions({
    queryKey: reportKeys.transactionPage(request),
    queryFn: () => actions.reports.transactions.orThrow(request),
  });
}

export function cashFlowReportQuery(filter: TransactionFilter) {
  return queryOptions({
    queryKey: reportKeys.cashFlow(filter),
    queryFn: () => actions.reports.cashFlow.orThrow(filter),
  });
}

export function customReportQuery(spec: CustomReportSpec) {
  return queryOptions({
    queryKey: reportKeys.custom(spec),
    queryFn: () => actions.reports.custom.orThrow(spec),
  });
}

export const savedReportKeys = { all: ["savedReports"] as const };

export function savedReportsQuery() {
  return queryOptions({
    queryKey: savedReportKeys.all,
    queryFn: () => actions.reports.listSaved.orThrow(),
  });
}

export function saveReport(input: SaveReportInput): Promise<SavedReport> {
  return actions.reports.save.orThrow(input);
}

export function deleteSavedReport(id: string): Promise<void> {
  return actions.reports.deleteSaved.orThrow({ id });
}
