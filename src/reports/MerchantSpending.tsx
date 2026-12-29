import type { CSSProperties } from "react";

import { CategoryName } from "../categories/ui";
import { appUrl } from "../shared/app-url";
import type { LocalDate } from "../shared/dates";
import { formatAmountValue, formatLocalDate } from "../shared/format";
import { t } from "../shared/i18n";
import { toMajorUnits } from "../shared/money";
import {
  DataBar,
  EmptyState,
  Link,
  Section,
  Stat,
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableCell,
  TableHeadCell,
  TableNumber,
  TableRow,
  TableTotal,
} from "../shared/self";
import { filterToSearchParams } from "../transactions/ui";
import type { MerchantSpending as MerchantSpendingData, MerchantTotal } from "./trends";

export type MerchantSpendingProps = {
  spending: readonly MerchantSpendingData[];
  from: LocalDate;
  to: LocalDate;
  categoryNames: Readonly<Record<string, string>>;
  className?: string;
  style?: CSSProperties;
};

const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 });

export function MerchantSpending({
  spending,
  from,
  to,
  categoryNames,
  className,
  style,
}: MerchantSpendingProps) {
  if (spending.length === 0) {
    return (
      <Section title={t("reports.merchants.title")} titleId="merchants-empty">
        <EmptyState icon="wallet" title={t("reports.merchants.empty")} />
      </Section>
    );
  }
  const several = spending.length > 1;
  return (
    <div data-merchant-spending className={className} style={style}>
      {spending.map((list) => {
        const titled = (label: string) =>
          several ? t("shared.withCurrency", { label, currency: list.currency }) : label;
        const merchantCount = list.merchants.length + (list.other?.count ?? 0);
        const top = list.merchants.slice(0, 5);
        const topShare =
          list.total.amount > 0n
            ? Number(top.reduce((sum, row) => sum + row.total.amount, 0n)) /
              Number(list.total.amount)
            : null;
        const largest = Math.max(...list.merchants.map((row) => toMajorUnits(row.total)), 0);
        return (
          <div key={list.currency} data-currency={list.currency}>
            <Section
              title={t("reports.cashFlow.summary")}
              titleId={`merchants-summary-${list.currency.toLowerCase()}`}
              body="flush"
              headHidden
            >
              <div className="stats">
                <Stat
                  data-measure="total"
                  label={titled(t("reports.moneyOut"))}
                  value={formatAmountValue(list.total)}
                />
                <Stat
                  data-measure="merchants"
                  label={t("reports.merchants.count")}
                  value={merchantCount}
                />
                <Stat
                  data-measure="top-share"
                  label={t("reports.merchants.top")}
                  value={topShare === null ? "–" : percent.format(topShare)}
                  note={t("reports.merchants.topNote")}
                />
              </div>
            </Section>
            <Section
              title={titled(t("reports.merchants.bySpending"))}
              titleId={`merchants-${list.currency.toLowerCase()}`}
              description={t("reports.merchants.refundsDeducted")}
            >
              <Table data-merchants columns={2} look="desk" frame="on-sheet">
                <TableHead>
                  <TableHeadName>{t("reports.merchants.merchant")}</TableHeadName>
                  <TableHeadCell data-bar-column />
                  <TableHeadNumber>{t("shared.total")}</TableHeadNumber>
                </TableHead>
                <tbody>
                  {list.merchants.map((row) => (
                    <TableRow
                      key={row.key}
                      data-merchant={row.key}
                      name={
                        <Link tone="quiet" href={merchantHref(row, from, to)}>
                          {row.merchant}
                        </Link>
                      }
                      detail={
                        <>
                          <CategoryName categoryId={row.categoryId}>
                            {row.categoryId === null
                              ? t("categories.none")
                              : (categoryNames[row.categoryId] ??
                                t("reports.merchants.unknownCategory"))}
                          </CategoryName>
                          {` · ${charges(row)} · ${t("reports.merchants.last", { date: formatLocalDate(row.lastDate) })}`}
                        </>
                      }
                    >
                      <TableCell data-bar-column>
                        <DataBar
                          flow="out"
                          share={largest === 0 ? 0 : toMajorUnits(row.total) / largest}
                        />
                      </TableCell>
                      <TableNumber>{formatAmountValue(row.total)}</TableNumber>
                    </TableRow>
                  ))}
                  {list.other === null ? null : (
                    <TableRow
                      data-other-merchants
                      name={
                        <span className="muted">
                          {t("reports.merchants.others", { count: list.other.count })}
                        </span>
                      }
                    >
                      <TableCell data-bar-column />
                      <TableNumber>{formatAmountValue(list.other.total)}</TableNumber>
                    </TableRow>
                  )}
                </tbody>
                <TableTotal
                  name={t("shared.total")}
                  values={[null, formatAmountValue(list.total)]}
                />
              </Table>
            </Section>
          </div>
        );
      })}
    </div>
  );
}

function charges(row: MerchantTotal): string {
  return t("reports.merchants.charges", {
    count: row.count,
    average: formatAmountValue(row.average),
  });
}

function merchantHref(row: MerchantTotal, from: LocalDate, to: LocalDate): string {
  return appUrl(
    `/transactions?${filterToSearchParams({
      from,
      to,
      kinds: ["expense"],
      ...(row.search === "" ? {} : { search: row.search }),
    }).toString()}`,
  );
}
