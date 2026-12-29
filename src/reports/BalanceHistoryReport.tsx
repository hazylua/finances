import { useMemo, type CSSProperties } from "react";

import { ChartContainer, LineChart } from "../charts";
import { formatCompactMoney, formatMajorUnits, formatMoney, formatMonth } from "../shared/format";
import { t } from "../shared/i18n";
import { toDecimalString, toMajorUnits, type Money } from "../shared/money";
import {
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableNumber,
  TableRow,
} from "../shared/self";
import type { AccountBalanceHistory, BalanceHistory, BalancePoint } from "./rules";

export type BalanceHistoryReportProps = {
  history: BalanceHistory;
  busy?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function BalanceHistoryReport({
  history,
  busy = false,
  className,
  style,
}: BalanceHistoryReportProps) {
  const xs = useMemo(
    () => history.months.map((month) => ({ key: month, label: formatMonth(month) })),
    [history.months],
  );
  if (history.accounts.length === 0) {
    return (
      <p data-balance-history-empty className="muted">
        {t("accounts.empty")}
      </p>
    );
  }
  const showCurrency = history.netPosition.length > 1;

  return (
    <div
      data-balance-history
      className={["stack gap-section", className].filter(Boolean).join(" ")}
      style={style}
    >
      {history.netPosition.map(({ currency, points }) => {
        const titled = (label: string) =>
          showCurrency ? t("shared.withCurrency", { label, currency }) : label;
        const accounts = history.accounts.filter((account) => account.currency === currency);
        const formatValue = (value: number) => formatMajorUnits(value, currency);
        const formatTick = (value: number) => formatCompactMoney(value, currency);
        return (
          <div key={currency} data-currency={currency} className="stack gap-section">
            <ChartContainer
              title={titled(t("reports.netWorth.monthly"))}
              description={
                points.length < history.months.length
                  ? t("reports.netWorth.completeMonths")
                  : undefined
              }
              busy={busy}
              table={
                <BalanceTable
                  months={history.months}
                  columns={[{ key: "net", label: t("reports.netPosition"), points }]}
                />
              }
            >
              {(width) => (
                <LineChart
                  xs={xs}
                  series={[{ key: "net", label: t("reports.netPosition"), points: toLine(points) }]}
                  width={width}
                  label={titled(t("reports.netWorth.monthly"))}
                  formatValue={formatValue}
                  formatTick={formatTick}
                />
              )}
            </ChartContainer>
            <ChartContainer
              title={titled(t("reports.netWorth.byAccount"))}
              busy={busy}
              table={<BalanceTable months={history.months} columns={accountColumns(accounts)} />}
            >
              {(width) => (
                <LineChart
                  xs={xs}
                  series={accounts.map((account) => ({
                    key: account.accountId,
                    label: account.name,
                    points: toLine(account.points),
                  }))}
                  width={width}
                  label={titled(t("reports.netWorth.byAccount"))}
                  formatValue={formatValue}
                  formatTick={formatTick}
                />
              )}
            </ChartContainer>
          </div>
        );
      })}
    </div>
  );
}

type Column = { key: string; label: string; points: readonly BalancePoint[] };

function accountColumns(accounts: readonly AccountBalanceHistory[]): Column[] {
  return accounts.map((account) => ({
    key: account.accountId,
    label: account.name,
    points: account.points,
  }));
}

function BalanceTable({ months, columns }: { months: readonly string[]; columns: Column[] }) {
  const byColumn = columns.map(
    (column) => new Map(column.points.map((point) => [point.month, point.balance])),
  );
  return (
    <Table columns={columns.length} frame="on-sheet">
      <TableHead>
        <TableHeadName>{t("reports.month")}</TableHeadName>
        {columns.map((column) => (
          <TableHeadNumber key={column.key}>{column.label}</TableHeadNumber>
        ))}
      </TableHead>
      <tbody>
        {months.map((month) => (
          <TableRow key={month} name={formatMonth(month)}>
            {byColumn.map((balances, index) => {
              const balance = balances.get(month);
              return (
                <TableNumber key={columns[index]?.key}>
                  {balance === undefined ? (
                    t("reports.netWorth.noHistory")
                  ) : (
                    <Amount value={balance} />
                  )}
                </TableNumber>
              );
            })}
          </TableRow>
        ))}
      </tbody>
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

function toLine(points: readonly BalancePoint[]) {
  return points.map((point) => ({ x: point.month, value: toMajorUnits(point.balance) }));
}
