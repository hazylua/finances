import { useMemo, type CSSProperties } from "react";

import { ChartContainer, ColumnChart } from "../charts";
import type { LocalDate } from "../shared/dates";
import {
  formatCompactNumber,
  formatDayMonth,
  formatMajorUnits,
  formatMoney,
  formatMonth,
  formatMonthShort,
} from "../shared/format";
import { t } from "../shared/i18n";
import {
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableNumber,
  TableRow,
} from "../shared/self";
import { toMajorUnits } from "../shared/money";
import type { MonthlyCashFlow } from "./rules";

export type CashFlowReportProps = {
  months: readonly MonthlyCashFlow[];
  span?: readonly string[] | undefined;
  historyStart?: LocalDate | undefined;
  busy?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function CashFlowReport({
  months,
  span,
  historyStart,
  busy = false,
  className,
  style,
}: CashFlowReportProps) {
  const currencies = useMemo(() => [...new Set(months.map((row) => row.currency))], [months]);

  if (months.length === 0) {
    return (
      <p data-cash-flow-report-empty className="muted">
        {t("reports.cashFlow.empty")}
      </p>
    );
  }
  return (
    <div
      data-cash-flow-report
      className={["stack gap-section", className].filter(Boolean).join(" ")}
      style={style}
    >
      {currencies.map((currency) => (
        <CurrencyCashFlow
          key={currency}
          currency={currency}
          months={months.filter((row) => row.currency === currency)}
          span={span}
          historyStart={historyStart}
          showCurrency={currencies.length > 1}
          busy={busy}
        />
      ))}
    </div>
  );
}

function CurrencyCashFlow({
  currency,
  months,
  span,
  historyStart,
  showCurrency,
  busy,
}: {
  currency: string;
  months: readonly MonthlyCashFlow[];
  span: readonly string[] | undefined;
  historyStart: LocalDate | undefined;
  showCurrency: boolean;
  busy: boolean;
}) {
  const groups = useMemo(() => {
    const byMonth = new Map(months.map((row) => [row.month, row]));
    const keys = span ?? months.map((row) => row.month);
    const years = new Set(keys.map((month) => month.slice(0, 4)));
    return keys.map((month) => {
      const row = byMonth.get(month);
      return {
        key: month,
        label: formatMonthShort(month, { year: years.size > 1 }),
        values:
          row === undefined ? [0, 0] : [toMajorUnits(row.income), -toMajorUnits(row.expenses)],
        net: row === undefined ? undefined : toMajorUnits(row.net),
      };
    });
  }, [months, span]);
  const historyMonth = historyStart?.slice(0, 7);
  const name = t("reports.cashFlow.byMonth");
  const title = showCurrency ? t("shared.withCurrency", { label: name, currency }) : name;

  return (
    <ChartContainer
      tableToggle="head"
      title={title}
      titleHidden={!showCurrency}
      busy={busy}
      table={
        <Table columns={3} frame="on-sheet">
          <TableHead>
            <TableHeadName>{t("reports.month")}</TableHeadName>
            <TableHeadNumber>{t("reports.moneyIn")}</TableHeadNumber>
            <TableHeadNumber>{t("reports.moneyOut")}</TableHeadNumber>
            <TableHeadNumber>{t("reports.net")}</TableHeadNumber>
          </TableHead>
          <tbody>
            {months.map((row) => (
              <TableRow key={row.month} name={formatMonth(row.month)}>
                <TableNumber>{formatMoney(row.income)}</TableNumber>
                <TableNumber>{formatMoney(row.expenses)}</TableNumber>
                <TableNumber data-negative={row.net.amount < 0n || undefined}>
                  {formatMoney(row.net)}
                </TableNumber>
              </TableRow>
            ))}
          </tbody>
        </Table>
      }
    >
      {(width) => (
        <ColumnChart
          series={[
            { key: "income", label: t("reports.moneyIn") },
            { key: "expenses", label: t("reports.moneyOut") },
          ]}
          groups={groups}
          width={width}
          height={240}
          margin={{ top: 8, bottom: 24, left: 56, right: 16 }}
          label={title}
          arrangement="diverging"
          tickCount={4}
          legend={false}
          historyStart={
            historyStart === undefined || historyMonth === undefined
              ? undefined
              : {
                  key: historyMonth,
                  label: t("reports.cashFlow.historyStarts", {
                    date: formatDayMonth(historyStart),
                  }),
                }
          }
          formatValue={(value) => formatMajorUnits(Math.abs(value), currency)}
          formatTick={(value) => formatCompactNumber(value).replace("-", "−")}
        />
      )}
    </ChartContainer>
  );
}
