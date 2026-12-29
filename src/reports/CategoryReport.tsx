import { useMemo, type CSSProperties } from "react";

import { CategoryName, type CategoryKind } from "../categories/ui";
import { currencySymbol, formatAmountValue } from "../shared/format";
import { t } from "../shared/i18n";
import {
  DataBar,
  Link,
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
import type { CategoryTotal } from "./rules";

export type CategoryReportProps = {
  rows: readonly CategoryTotal[];
  kind: CategoryKind;
  title: string;
  hrefFor?: (row: CategoryTotal) => string;
  busy?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function CategoryReport({
  rows,
  kind,
  title,
  hrefFor,
  busy = false,
  className,
  style,
}: CategoryReportProps) {
  const ofKind = useMemo(() => rows.filter((row) => row.kind === kind), [rows, kind]);
  const currencies = useMemo(() => [...new Set(ofKind.map((row) => row.currency))], [ofKind]);

  if (ofKind.length === 0) {
    return (
      <p data-category-report-empty className="muted">
        {t("reports.byCategory.empty")}
      </p>
    );
  }
  return (
    <div
      data-category-report={kind}
      aria-busy={busy || undefined}
      className={["stack gap-section", className].filter(Boolean).join(" ")}
      style={style}
    >
      {currencies.map((currency) => (
        <CategoryTable
          key={currency}
          rows={ofKind.filter((row) => row.currency === currency)}
          currency={currency}
          caption={
            currencies.length > 1 ? t("shared.withCurrency", { label: title, currency }) : undefined
          }
          flow={kind === "expense" ? "out" : "in"}
          hrefFor={hrefFor}
        />
      ))}
    </div>
  );
}

function CategoryTable({
  rows,
  currency,
  caption,
  flow,
  hrefFor,
}: {
  rows: readonly CategoryTotal[];
  currency: string;
  caption: string | undefined;
  flow: "in" | "out";
  hrefFor: ((row: CategoryTotal) => string) | undefined;
}) {
  const total = rows.reduce((sum, row) => sum + row.total.amount, 0n);
  const largest = rows.reduce(
    (most, row) => (row.total.amount > most ? row.total.amount : most),
    0n,
  );
  const share = (amount: bigint) =>
    total === 0n ? 0 : Number((amount * 10_000n) / total) / 10_000;
  return (
    <Table columns={3} frame="on-sheet" caption={caption}>
      <TableHead>
        <TableHeadName>{t("categories.category")}</TableHeadName>
        <TableHeadCell data-bar-column />
        <TableHeadNumber>{currencySymbol(currency)}</TableHeadNumber>
        <TableHeadNumber>{t("reports.byCategory.share")}</TableHeadNumber>
      </TableHead>
      <tbody>
        {rows.map((row) => {
          const name = row.categoryName ?? t("categories.none");
          return (
            <TableRow
              key={row.categoryId ?? "none"}
              data-category={row.categoryId ?? "none"}
              name={
                <CategoryName categoryId={row.categoryId}>
                  {hrefFor ? (
                    <Link tone="quiet" href={hrefFor(row)}>
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </CategoryName>
              }
            >
              <TableCell data-bar-column>
                <DataBar
                  flow={flow}
                  share={
                    largest <= 0n ? 0 : Number((row.total.amount * 10_000n) / largest) / 10_000
                  }
                />
              </TableCell>
              <TableNumber data-negative={row.total.amount < 0n || undefined}>
                {row.total.amount < 0n ? "−" : ""}
                {formatAmountValue(row.total)}
              </TableNumber>
              <TableNumber>{formatShare(share(row.total.amount))}</TableNumber>
            </TableRow>
          );
        })}
      </tbody>
      <TableTotal
        name={t("shared.total")}
        values={[
          null,
          `${total < 0n ? "−" : ""}${formatAmountValue({ amount: total, currency })}`,
          formatShare(total === 0n ? 0 : 1),
        ]}
      />
    </Table>
  );
}

function formatShare(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}
