import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { AccountOverview } from "../accounts/ui";
import type { Category } from "../categories/ui";
import {
  customReportQuery,
  deleteSavedReport,
  saveReport,
  savedReportKeys,
  savedReportsQuery,
} from "../reports/queries";
import {
  customReportUrlCodec,
  CustomReportResult,
  ReportOptions,
  SavedReportList,
  SaveReportForm,
  withReportFilter,
  type CustomReport,
  type CustomReportSpec,
  type SavedReport,
} from "../reports/ui";
import { appUrl } from "../shared/app-url";
import type { LocalDate } from "../shared/dates";
import { t } from "../shared/i18n";
import { useUrlState } from "../shared/url-state";
import { filterToSearchParams, TransactionFilters } from "../transactions/ui";
import { Notice, Section, PageLead, PageSheet } from "../shared/self";
import { failureCause } from "./failure-cause";
import { linkParamNames, type LinkParam } from "./link-params";
import { QueryRoot } from "./QueryRoot";

export type CustomReportViewProps = {
  initialSpec: CustomReportSpec;
  ignoredParams: LinkParam[];
  today: LocalDate;
  report: CustomReport;
  savedReports: SavedReport[];
  accounts: AccountOverview[];
  categories: Category[];
};

export function CustomReportView(props: CustomReportViewProps) {
  return (
    <QueryRoot
      seed={[
        [customReportQuery(props.initialSpec).queryKey, props.report],
        [savedReportsQuery().queryKey, props.savedReports],
      ]}
    >
      <CustomReportBuilder {...props} />
    </QueryRoot>
  );
}

function CustomReportBuilder({
  initialSpec,
  ignoredParams,
  today,
  accounts,
  categories,
}: CustomReportViewProps) {
  const queryClient = useQueryClient();
  const [spec, setSpec] = useUrlState(initialSpec, customReportUrlCodec);
  const report = useQuery({ ...customReportQuery(spec), placeholderData: keepPreviousData });
  const saved = useQuery(savedReportsQuery());
  const busy = report.isFetching;

  const [formKey, setFormKey] = useState(0);
  const save = useMutation({
    mutationFn: (name: string) => saveReport({ name, spec }),
    onSuccess: async () => {
      setFormKey((key) => key + 1);
      await queryClient.invalidateQueries({ queryKey: savedReportKeys.all });
    },
  });

  const [deleted, setDeleted] = useState<readonly SavedReport[]>([]);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const startPending = ({ id }: SavedReport) => setPendingIds((ids) => new Set(ids).add(id));
  const finishPending = async ({ id }: SavedReport) => {
    await queryClient.invalidateQueries({ queryKey: savedReportKeys.all });
    setPendingIds((ids) => new Set([...ids].filter((pending) => pending !== id)));
  };
  const remove = useMutation({
    mutationFn: (target: SavedReport) => deleteSavedReport(target.id),
    onMutate: startPending,
    onSuccess: (_data, target) =>
      setDeleted((previous) => [...previous.filter(({ name }) => name !== target.name), target]),
    onSettled: (_data, _error, target) => finishPending(target),
  });
  const undoRemove = useMutation({
    mutationFn: ({ name, query }: SavedReport) =>
      saveReport({ name, spec: customReportUrlCodec.read(new URLSearchParams(query)) }),
    onMutate: startPending,
    onSettled: (_data, _error, target) => finishPending(target),
  });

  return (
    <>
      {spec === initialSpec && ignoredParams.length > 0 ? (
        <PageLead>
          <Notice tone="warning">
            {t("reports.custom.ignoredOptions", { names: linkParamNames(ignoredParams) })}
          </Notice>
        </PageLead>
      ) : null}
      <PageSheet>
        <Section title={t("reports.custom.filters")} titleId="filters-heading">
          <TransactionFilters
            filter={spec.filter}
            onChange={(filter) => setSpec(withReportFilter(spec, filter))}
            accounts={accounts}
            categories={categories}
            action={appUrl("/reports/custom")}
            today={today}
          >
            <ReportOptions spec={spec} onChange={setSpec} />
          </TransactionFilters>
        </Section>
        <Section title={t("reports.custom.report")} titleId="report-heading" aria-busy={busy}>
          {report.error ? (
            <Notice kind="failure" tone="danger">
              {t("reports.errors.load", { cause: failureCause(report.error) })}
            </Notice>
          ) : null}
          {report.data ? (
            <CustomReportResult
              report={report.data}
              hrefFor={(filter) =>
                appUrl(`/transactions?${filterToSearchParams(filter).toString()}`)
              }
              busy={busy}
            />
          ) : null}
          <SaveReportForm
            key={formKey}
            onSubmit={(name) => save.mutate(name)}
            pending={save.isPending}
            error={save.error?.message}
          />
        </Section>
        <Section title={t("reports.saved.title")} titleId="saved-heading">
          {remove.error ? (
            <Notice kind="failure" tone="danger">
              {t("reports.errors.delete", { cause: failureCause(remove.error) })}
            </Notice>
          ) : null}
          {undoRemove.error ? (
            <Notice kind="failure" tone="danger">
              {t("reports.errors.undoDelete", { cause: failureCause(undoRemove.error) })}
            </Notice>
          ) : null}
          <SavedReportList
            reports={saved.data ?? []}
            deleted={deleted}
            onDelete={(target) => remove.mutate(target)}
            onUndoDelete={(target) => undoRemove.mutate(target)}
            pendingIds={pendingIds}
          />
        </Section>
      </PageSheet>
    </>
  );
}
