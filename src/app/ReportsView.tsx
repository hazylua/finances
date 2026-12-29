import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { AccountOverview } from "../accounts/ui";
import type { Category } from "../categories/ui";
import { cashFlowReportQuery } from "../reports/queries";
import {
  CashFlowReport,
  CategoryReport,
  FinancialSummary,
  type CashFlowReportData,
  type CategoryTotal,
} from "../reports/ui";
import { appUrl } from "../shared/app-url";
import { t } from "../shared/i18n";
import { useUrlState } from "../shared/url-state";
import {
  filterToSearchParams,
  filterUrlCodec,
  TransactionFilters,
  updateFilter,
  type TransactionFilter,
} from "../transactions/ui";
import { ChartTableToggle, Legend } from "../charts";
import { addMonths, monthOf, monthRange, monthsIn, type LocalDate } from "../shared/dates";
import {
  ButtonLink,
  Icon,
  Notice,
  Section,
  Segmented,
  PageLead,
  PageSheet,
  SectionPair,
} from "../shared/self";
import { failureCause } from "./failure-cause";
import { linkParamNames, type LinkParam } from "./link-params";
import { QueryRoot } from "./QueryRoot";

export type ReportsViewProps = {
  initialFilter: TransactionFilter;
  ignoredParams: LinkParam[];
  today: LocalDate;
  report: CashFlowReportData;
  accounts: AccountOverview[];
  categories: Category[];
};

export function ReportsView(props: ReportsViewProps) {
  return (
    <QueryRoot seed={[[cashFlowReportQuery(props.initialFilter).queryKey, props.report]]}>
      <Reports {...props} />
    </QueryRoot>
  );
}

function Reports({ initialFilter, ignoredParams, today, accounts, categories }: ReportsViewProps) {
  const [filter, setFilter] = useUrlState(initialFilter, filterUrlCodec);
  const report = useQuery({ ...cashFlowReportQuery(filter), placeholderData: keepPreviousData });
  const busy = report.isFetching;

  const transactionsOf = (row: CategoryTotal) =>
    appUrl(
      `/transactions?${filterToSearchParams(
        updateFilter(filter, { categoryIds: [row.categoryId], kinds: [row.kind] }),
      ).toString()}`,
    );

  return (
    <>
      <PageLead>
        {filter === initialFilter && ignoredParams.length > 0 ? (
          <Notice tone="warning">
            {t("transactions.filters.ignored", { names: linkParamNames(ignoredParams) })}
          </Notice>
        ) : null}
        <TransactionFilters
          filter={filter}
          onChange={setFilter}
          accounts={accounts}
          categories={categories}
          action={appUrl("/reports")}
          today={today}
        >
          <Segmented
            label={t("reports.cashFlow.period")}
            options={periodOptions(today).map(({ key }) => ({
              value: key,
              label: t(`reports.cashFlow.periods.${key}`),
            }))}
            value={
              periodOptions(today).find(
                (option) => option.from === filter.from && option.to === filter.to,
              )?.key
            }
            onChange={(key) => {
              const option = periodOptions(today).find((candidate) => candidate.key === key);
              if (option) setFilter(updateFilter(filter, { from: option.from, to: option.to }));
            }}
          />
          <ButtonLink
            variant="ghost"
            size="sm"
            icon="sliders-horizontal"
            href={appUrl(`/reports/custom?${filterToSearchParams(filter).toString()}`)}
          >
            {t("reports.cashFlow.openCustom")}
          </ButtonLink>
        </TransactionFilters>
        {report.error ? (
          <Notice kind="failure" tone="danger">
            {t("reports.errors.load", { cause: failureCause(report.error) })}
          </Notice>
        ) : null}
      </PageLead>
      {report.data ? (
        <PageSheet aria-busy={busy}>
          <Section
            title={t("reports.cashFlow.summary")}
            titleId="summary-heading"
            body="flush"
            headHidden
            data-summary
          >
            <div className="stats">
              <FinancialSummary
                totals={report.data.totals}
                monthsWithData={monthsWithData(report.data.months)}
              />
            </div>
          </Section>
          <Section
            title={t("reports.cashFlow.title")}
            titleId="cash-flow-heading"
            actions={
              <>
                <Legend
                  held="section.action"
                  series={[
                    { key: "income", label: t("reports.moneyIn") },
                    { key: "expenses", label: t("reports.moneyOut") },
                  ]}
                  tick={t("reports.net")}
                />
                <ChartTableToggle glyph={<Icon scope="button" name="icon" glyph="table-2" />} />
              </>
            }
          >
            <CashFlowReport
              months={report.data.months}
              span={
                filter.from === undefined || filter.to === undefined
                  ? undefined
                  : monthsIn({ from: filter.from, to: filter.to })
              }
              historyStart={report.data.historyStart}
              busy={busy}
            />
          </Section>
          <SectionPair
            main={
              <Section
                title={t("reports.byCategory.moneyOut")}
                titleId="expenses-heading"
                description={categoryCount(report.data.categories, "expense")}
              >
                <CategoryReport
                  rows={report.data.categories}
                  kind="expense"
                  title={t("reports.byCategory.moneyOut")}
                  hrefFor={transactionsOf}
                  busy={busy}
                />
              </Section>
            }
            side={
              <Section
                title={t("reports.byCategory.moneyIn")}
                titleId="income-heading"
                description={categoryCount(report.data.categories, "income")}
              >
                <CategoryReport
                  rows={report.data.categories}
                  kind="income"
                  title={t("reports.byCategory.moneyIn")}
                  hrefFor={transactionsOf}
                  busy={busy}
                />
              </Section>
            }
          />
        </PageSheet>
      ) : null}
    </>
  );
}

function monthsWithData(months: readonly { currency: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of months) counts.set(row.currency, (counts.get(row.currency) ?? 0) + 1);
  return counts;
}

function categoryCount(rows: readonly CategoryTotal[], kind: CategoryTotal["kind"]): string {
  const count = new Set(rows.filter((row) => row.kind === kind).map((row) => row.categoryId)).size;
  return t("categories.count", { count });
}

type PeriodKey = "this-month" | "last-month" | "3-months" | "6-months" | "all";

function periodOptions(
  today: LocalDate,
): { key: PeriodKey; from: LocalDate | undefined; to: LocalDate | undefined }[] {
  const month = monthOf(today);
  const months = (count: number) => ({
    from: monthRange(addMonths(month, 1 - count)).from,
    to: monthRange(month).to,
  });
  return [
    { key: "this-month", ...months(1) },
    { key: "last-month", ...monthRange(addMonths(month, -1)) },
    { key: "3-months", ...months(3) },
    { key: "6-months", ...months(6) },
    { key: "all", from: undefined, to: undefined },
  ];
}
