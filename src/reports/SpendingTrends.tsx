import type { CSSProperties } from "react";

import { CategoryName } from "../categories/ui";
import { appUrl } from "../shared/app-url";
import { monthRange } from "../shared/dates";
import { formatAmountValue, formatMonth } from "../shared/format";
import { t } from "../shared/i18n";
import type { Money } from "../shared/money";
import {
  EmptyState,
  Link,
  Section,
  Stat,
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableNumber,
  TableRow,
  TableTotal,
} from "../shared/self";
import { filterToSearchParams } from "../transactions/ui";
import type { MonthSummary, SpendingTrend } from "./trends";

export type SpendingTrendsProps = {
  trends: readonly SpendingTrend[];
  className?: string;
  style?: CSSProperties;
};

const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 });

export function SpendingTrends({ trends, className, style }: SpendingTrendsProps) {
  if (trends.length === 0) {
    return (
      <Section title={t("reports.trends.months")} titleId="trends-empty">
        <EmptyState icon="chart-column" title={t("reports.trends.empty")} />
      </Section>
    );
  }
  const several = trends.length > 1;
  return (
    <div data-spending-trends className={className} style={style}>
      {trends.map((trend) => {
        const titled = (label: string) =>
          several ? t("shared.withCurrency", { label, currency: trend.currency }) : label;
        const id = trend.currency.toLowerCase();
        return (
          <div key={trend.currency} data-currency={trend.currency}>
            {trend.average === null ? null : (
              <Section
                title={t("reports.cashFlow.summary")}
                titleId={`trends-summary-${id}`}
                body="flush"
                headHidden
              >
                <div className="stats" data-averages>
                  <Stat
                    data-measure="income"
                    label={titled(t("reports.trends.averageIn"))}
                    value={formatAmountValue(trend.average.income)}
                  />
                  <Stat
                    data-measure="expenses"
                    label={titled(t("reports.trends.averageOut"))}
                    value={formatAmountValue(trend.average.expenses)}
                  />
                  <Stat
                    data-measure="savings-rate"
                    label={titled(t("reports.savingsRate"))}
                    value={rate(trend.average.savingsRate)}
                  />
                </div>
              </Section>
            )}
            <Section
              title={titled(t("reports.trends.byMonth"))}
              titleId={`trends-months-${id}`}
              description={averageNote(trend)}
            >
              <SummaryTable trend={trend} />
            </Section>
            <Section
              title={titled(t("reports.trends.byCategory"))}
              titleId={`trends-categories-${id}`}
            >
              <CategoryTable trend={trend} />
            </Section>
          </div>
        );
      })}
    </div>
  );
}

function SummaryTable({ trend }: { trend: SpendingTrend }) {
  const rows = trend.summaries.toReversed();
  return (
    <Table data-trend-months columns={4} frame="on-sheet">
      <TableHead>
        <TableHeadName>{t("reports.month")}</TableHeadName>
        <TableHeadNumber>{t("reports.moneyIn")}</TableHeadNumber>
        <TableHeadNumber>{t("reports.moneyOut")}</TableHeadNumber>
        <TableHeadNumber>{t("reports.net")}</TableHeadNumber>
        <TableHeadNumber>{t("reports.trends.saved")}</TableHeadNumber>
      </TableHead>
      <tbody>
        {rows.map((row) => (
          <TableRow
            key={row.month}
            data-month={row.month}
            name={
              <Link tone="quiet" href={transactionsHref(row.month)}>
                {formatMonth(row.month)}
                {inProgress(trend, row) ? (
                  <span className="muted">{` · ${t("reports.trends.soFar")}`}</span>
                ) : null}
              </Link>
            }
          >
            <TableNumber>{formatAmountValue(row.income)}</TableNumber>
            <TableNumber>{formatAmountValue(row.expenses)}</TableNumber>
            <TableNumber data-negative={row.net.amount < 0n || undefined}>
              {formatAmountValue(row.net)}
            </TableNumber>
            <TableNumber data-negative={(row.savingsRate ?? 0) < 0 || undefined}>
              {rate(row.savingsRate)}
            </TableNumber>
          </TableRow>
        ))}
      </tbody>
      {trend.average === null ? null : (
        <TableTotal
          name={t("reports.average")}
          values={[
            formatAmountValue(trend.average.income),
            formatAmountValue(trend.average.expenses),
            formatAmountValue(trend.average.net),
            rate(trend.average.savingsRate),
          ]}
        />
      )}
    </Table>
  );
}

function CategoryTable({ trend }: { trend: SpendingTrend }) {
  if (trend.categories.length === 0) {
    return <p className="muted">{t("reports.trends.noSpending")}</p>;
  }
  return (
    <div className="table-scroll">
      <Table data-trend-categories columns={trend.months.length + 1} frame="on-sheet">
        <TableHead>
          <TableHeadName>{t("categories.category")}</TableHeadName>
          {trend.months.map((month) => (
            <TableHeadNumber key={month}>{formatMonth(month)}</TableHeadNumber>
          ))}
          <TableHeadNumber>{t("reports.average")}</TableHeadNumber>
        </TableHead>
        <tbody>
          {trend.categories.map((row) => (
            <TableRow
              key={row.categoryId ?? "none"}
              data-category={row.categoryId ?? "none"}
              name={
                <CategoryName categoryId={row.categoryId}>
                  {row.categoryName ?? t("categories.none")}
                </CategoryName>
              }
            >
              {trend.months.map((month, index) => (
                <TableNumber key={month}>
                  <MonthAmount
                    value={row.months[index]}
                    href={transactionsHref(month, row.categoryId)}
                  />
                </TableNumber>
              ))}
              <TableNumber data-average>
                {row.average === null ? "–" : formatAmountValue(row.average)}
              </TableNumber>
            </TableRow>
          ))}
        </tbody>
        <TableTotal
          values={[
            ...trend.summaries.map((month) => formatAmountValue(month.expenses)),
            trend.average === null ? "–" : formatAmountValue(trend.average.expenses),
          ]}
        />
      </Table>
    </div>
  );
}

function MonthAmount({ value, href }: { value: Money | undefined; href: string }) {
  if (value === undefined || value.amount === 0n) return <span className="muted">–</span>;
  return (
    <Link tone="quiet" href={href}>
      {formatAmountValue(value)}
    </Link>
  );
}

function transactionsHref(month: string, categoryId?: string | null): string {
  const range = monthRange(month);
  return appUrl(
    `/transactions?${filterToSearchParams({
      from: range.from,
      to: range.to,
      ...(categoryId === undefined ? { kinds: ["income", "expense"] } : {}),
      ...(categoryId === undefined ? {} : { categoryIds: [categoryId], kinds: ["expense"] }),
    }).toString()}`,
  );
}

function inProgress(trend: SpendingTrend, row: MonthSummary): boolean {
  return trend.months.indexOf(row.month) >= trend.completeMonths;
}

function averageNote(trend: SpendingTrend): string | undefined {
  if (trend.completeMonths === 0) return undefined;
  return t("reports.trends.averagesOver", { count: trend.completeMonths });
}

function rate(value: number | null): string {
  return value === null ? "–" : percent.format(value);
}
