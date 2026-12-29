import { formatMonth } from "../shared/format";
import { t } from "../shared/i18n";
import type { CustomReportRow } from "./rules";
import type { ReportGrouping } from "./types";

export function customReportRowName(
  row: Pick<CustomReportRow, "key" | "label" | "foldedGroups">,
  groupBy: ReportGrouping,
): string {
  if (row.foldedGroups !== undefined) {
    return t("reports.custom.others", { count: row.foldedGroups });
  }
  if (groupBy === "month") {
    return formatMonth(row.key);
  }
  if (row.label !== null) {
    return row.label;
  }
  switch (groupBy) {
    case "institution":
      return t("reports.custom.unknownInstitution");
    case "merchant":
      return t("reports.custom.noDescription");
    default:
      return t("categories.none");
  }
}
