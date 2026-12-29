import { useMemo, type CSSProperties } from "react";

import { BarChart, ChartContainer, ColumnChart } from "../charts";
import {
  formatCompactMoney,
  formatDateRange,
  formatMajorUnits,
  formatMoney,
  formatMoneyChange,
  formatMonth,
  formatPercentChange,
} from "../shared/format";
import { t } from "../shared/i18n";
import { subtractMoney, toDecimalString, toMajorUnits, type Money } from "../shared/money";
import {
  Delta,
  Link,
  Stat,
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableNumber,
  TableRow,
  TableTotal,
} from "../shared/self";
import type { TransactionFilter } from "../transactions/ui";
import { customReportRowName } from "./row-name";
import {
  relativeChange,
  type CustomReport,
  type CustomReportRow,
  type CustomReportTotal,
} from "./rules";
import type { ReportGrouping } from "./types";

export type CustomReportResultProps = {
  report: CustomReport;
  hrefFor?: (filter: TransactionFilter) => string;
  busy?: boolean;
  className?: string;
  style?: CSSProperties;
};

type PeriodLabels = { current: string; previous: string };

export function CustomReportResult({
  report,
  hrefFor,
  busy = false,
  className,
  style,
}: CustomReportResultProps) {
  const periods = useMemo(
    () =>
      report.periods === null
        ? undefined
        : {
            current: formatDateRange(report.periods.current),
            previous: formatDateRange(report.periods.previous),
          },
    [report.periods],
  );

  if (report.rows.length === 0) {
    return (
      <p data-custom-report-empty className="muted">
        {t("reports.custom.empty")}
      </p>
    );
  }
  const { spec } = report;
  const name = t("reports.custom.resultTitle", {
    measure: t(`reports.custom.measures.${spec.measure}`),
    grouping: t(`reports.custom.groupingsInTitle.${spec.groupBy}`),
  });
  const showCurrency = report.totals.length > 1;

  return (
    <div
      data-custom-report
      className={["stack gap-section", className].filter(Boolean).join(" ")}
      style={style}
    >
      {report.totals.map((total) => (
        <CurrencyReport
          key={total.currency}
          title={
            showCurrency
              ? t("shared.withCurrency", { label: name, currency: total.currency })
              : name
          }
          groupBy={spec.groupBy}
          total={total}
          rows={report.rows.filter((row) => row.currency === total.currency)}
          periods={periods}
          hrefFor={hrefFor}
          busy={busy}
          upIsGood={spec.measure !== "expenses"}
          flow={spec.measure === "expenses" ? "out" : spec.measure === "income" ? "in" : undefined}
        />
      ))}
    </div>
  );
}

function CurrencyReport({
  title,
  groupBy,
  total,
  rows,
  periods,
  hrefFor,
  busy,
  upIsGood,
  flow,
}: {
  title: string;
  groupBy: ReportGrouping;
  total: CustomReportTotal;
  rows: readonly CustomReportRow[];
  periods: PeriodLabels | undefined;
  hrefFor: ((filter: TransactionFilter) => string) | undefined;
  busy: boolean;
  upIsGood: boolean;
  flow: "in" | "out" | undefined;
}) {
  const { currency } = total;
  const byMonth = groupBy === "month";
  const formatValue = (value: number) => formatMajorUnits(value, currency);
  const comparing = total.previous !== null;

  return (
    <section data-currency={currency} aria-label={title} className="stack gap-block">
      <Totals total={total} periods={periods} upIsGood={upIsGood} />
      <ChartContainer
        title={title}
        flow={flow}
        description={periods ? t("reports.custom.comparedPeriods", periods) : undefined}
        busy={busy}
        table={
          <ReportTable
            groupBy={groupBy}
            rows={rows}
            total={total}
            periods={periods}
            hrefFor={hrefFor}
            upIsGood={upIsGood}
          />
        }
      >
        {(width) =>
          byMonth ? (
            <ColumnChart
              series={
                comparing && periods
                  ? [
                      { key: "current", label: periods.current },
                      { key: "previous", label: periods.previous },
                    ]
                  : [{ key: "current", label: title }]
              }
              groups={rows.map((row) => ({
                key: row.key,
                label: formatMonth(row.key),
                values:
                  row.previous === null
                    ? [toMajorUnits(row.current)]
                    : [toMajorUnits(row.current), toMajorUnits(row.previous)],
              }))}
              width={width}
              label={title}
              formatValue={formatValue}
              formatTick={(value) => formatCompactMoney(value, currency)}
            />
          ) : (
            <BarChart
              items={rows.map((row) => ({
                key: row.key,
                label: customReportRowName(row, groupBy),
                value: toMajorUnits(row.current),
                previous: row.previous === null ? undefined : toMajorUnits(row.previous),
                detail: t("transactions.count", { count: row.transactionCount }),
              }))}
              periods={periods}
              width={width}
              label={title}
              formatValue={formatValue}
            />
          )
        }
      </ChartContainer>
    </section>
  );
}

function Totals({
  total,
  periods,
  upIsGood,
}: {
  total: CustomReportTotal;
  periods: PeriodLabels | undefined;
  upIsGood: boolean;
}) {
  return (
    <div data-custom-report-totals className="grid gap-4">
      <Stat
        data-period="current"
        label={
          periods ? t("reports.custom.totalFor", { period: periods.current }) : t("shared.total")
        }
        value={<Amount value={total.current} />}
        delta={
          total.previous === null ? undefined : (
            <Change
              current={total.current}
              previous={total.previous}
              upIsGood={upIsGood}
              held="stat.delta"
            />
          )
        }
      />
      {total.previous === null ? null : (
        <Stat
          data-period="previous"
          label={
            periods
              ? t("reports.custom.totalFor", { period: periods.previous })
              : t("reports.custom.earlierTotal")
          }
          value={<Amount value={total.previous} />}
        />
      )}
    </div>
  );
}

function ReportTable({
  groupBy,
  rows,
  total,
  periods,
  hrefFor,
  upIsGood,
}: {
  groupBy: ReportGrouping;
  rows: readonly CustomReportRow[];
  total: CustomReportTotal;
  periods: PeriodLabels | undefined;
  hrefFor: ((filter: TransactionFilter) => string) | undefined;
  upIsGood: boolean;
}) {
  const comparing = total.previous !== null;
  return (
    <Table columns={comparing ? 4 : 2} frame="on-sheet">
      <TableHead>
        <TableHeadName>{t(`reports.custom.groupings.${groupBy}`)}</TableHeadName>
        <TableHeadNumber>{periods?.current ?? t("shared.total")}</TableHeadNumber>
        {comparing ? (
          <>
            <TableHeadNumber>{periods?.previous ?? t("reports.custom.earlier")}</TableHeadNumber>
            <TableHeadNumber>{t("reports.custom.change")}</TableHeadNumber>
          </>
        ) : null}
        <TableHeadNumber>{t("reports.custom.transactions")}</TableHeadNumber>
      </TableHead>
      <tbody>
        {rows.map((row) => {
          const label = customReportRowName(row, groupBy);
          return (
            <TableRow
              key={row.key}
              name={
                hrefFor && row.filter ? (
                  <Link tone="quiet" href={hrefFor(row.filter)}>
                    {label}
                  </Link>
                ) : (
                  label
                )
              }
            >
              <TableNumber>
                <Amount value={row.current} />
              </TableNumber>
              {comparing ? (
                <>
                  <TableNumber>
                    {row.previous === null ? null : <Amount value={row.previous} />}
                  </TableNumber>
                  <TableNumber>
                    {row.previous === null ? null : (
                      <Change current={row.current} previous={row.previous} upIsGood={upIsGood} />
                    )}
                  </TableNumber>
                </>
              ) : null}
              <TableNumber>{row.transactionCount}</TableNumber>
            </TableRow>
          );
        })}
      </tbody>
      <TableTotal
        values={[
          <Amount key="current" value={total.current} />,
          ...(total.previous === null
            ? []
            : [
                <Amount key="previous" value={total.previous} />,
                <ChangeText key="change" current={total.current} previous={total.previous} />,
              ]),
          rows.reduce((count, row) => count + row.transactionCount, 0),
        ]}
      />
    </Table>
  );
}

function Amount({ value }: { value: Money }) {
  return (
    <data value={toDecimalString(value)} data-negative={value.amount < 0n || undefined}>
      {formatMoney(value)}
    </data>
  );
}

function ChangeText({ current, previous }: { current: Money; previous: Money }) {
  const difference = subtractMoney(current, previous);
  const ratio = relativeChange(current, previous);
  return (
    <data
      value={toDecimalString(difference)}
      data-direction={difference.amount > 0n ? "up" : difference.amount < 0n ? "down" : "unchanged"}
    >
      {formatMoneyChange(difference)}
      {ratio === null ? null : ` (${formatPercentChange(ratio)})`}
    </data>
  );
}

function Change({
  current,
  previous,
  upIsGood,
  held,
}: {
  current: Money;
  previous: Money;
  upIsGood: boolean;
  held?: string;
}) {
  const sign = subtractMoney(current, previous).amount;
  const direction = sign > 0n ? "up" : sign < 0n ? "down" : "flat";
  const outcome =
    direction === "flat" ? "neutral" : (direction === "up") === upIsGood ? "good" : "bad";
  return (
    <Delta
      direction={direction}
      outcome={outcome}
      held={held}
      value={<ChangeText current={current} previous={previous} />}
      word={direction === "flat" ? t("shared.unchanged") : t(`shared.${direction}`)}
    />
  );
}
