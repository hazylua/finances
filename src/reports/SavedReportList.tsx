import type { CSSProperties } from "react";

import { appUrl } from "../shared/app-url";
import { t } from "../shared/i18n";
import { Button, Link } from "../shared/self";

import type { SavedReport } from "./types";

export type SavedReportListProps = {
  reports: readonly SavedReport[];
  deleted?: readonly SavedReport[];
  onDelete?: (report: SavedReport) => void;
  onUndoDelete?: (report: SavedReport) => void;
  pendingIds?: ReadonlySet<string>;
  className?: string;
  style?: CSSProperties;
};

export function SavedReportList({
  reports,
  deleted = [],
  onDelete,
  onUndoDelete,
  pendingIds,
  className,
  style,
}: SavedReportListProps) {
  const names = new Set(reports.map((report) => report.name));
  const rows = [
    ...reports.map((report) => ({ report, isDeleted: false })),
    ...deleted
      .filter((report) => !names.has(report.name))
      .map((report) => ({ report, isDeleted: true })),
  ].toSorted((a, b) => a.report.name.localeCompare(b.report.name));
  if (rows.length === 0) {
    return (
      <p data-saved-reports-empty className="muted">
        {t("reports.saved.empty")}
      </p>
    );
  }
  return (
    <ul
      data-saved-reports
      className={["stack gap-2", className].filter(Boolean).join(" ")}
      style={style}
    >
      {rows.map(({ report, isDeleted }) => {
        const act = isDeleted ? onUndoDelete : onDelete;
        const isPending = pendingIds?.has(report.id) ?? false;
        return (
          <li key={report.name} className="row gap-2">
            {isDeleted ? (
              <del className="muted">{report.name}</del>
            ) : (
              <Link tone="quiet" href={savedReportHref(report)}>
                {report.name}
              </Link>
            )}
            {act ? (
              <Button
                size="sm"
                variant={isDeleted ? "secondary" : "ghost"}
                onClick={() => {
                  if (!isPending) act(report);
                }}
                aria-disabled={isPending}
                aria-label={t(isDeleted ? "reports.saved.undoNamed" : "reports.saved.deleteNamed", {
                  name: report.name,
                })}
              >
                {t(isDeleted ? "reports.saved.undo" : "reports.saved.delete")}
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function savedReportHref(report: SavedReport): string {
  return appUrl(report.query === "" ? "/reports/custom" : `/reports/custom?${report.query}`);
}
