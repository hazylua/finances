import type { CSSProperties } from "react";

import { currencySymbol, formatAmountValue } from "../shared/format";
import { t } from "../shared/i18n";
import { toDecimalString, toMajorUnits, type Money } from "../shared/money";
import { Amount, Stat } from "../shared/self";
import type { CashFlowTotals } from "./rules";

export type FinancialSummaryProps = {
  totals: readonly CashFlowTotals[];
  monthsWithData?: ReadonlyMap<string, number> | undefined;
  className?: string;
  style?: CSSProperties;
};

export function FinancialSummary({
  totals,
  monthsWithData,
  className,
  style,
}: FinancialSummaryProps) {
  if (totals.length === 0) {
    return (
      <p data-financial-summary-empty className="muted">
        {t("reports.cashFlow.empty")}
      </p>
    );
  }
  const showCurrency = totals.length > 1;
  const label = (name: string, currency: string) =>
    showCurrency ? t("shared.inCurrency", { label: name, currency }) : name;
  return (
    <>
      {totals.flatMap((row) => {
        const months = monthsWithData?.get(row.currency);
        const income = toMajorUnits(row.income);
        const rate = income <= 0 ? undefined : toMajorUnits(row.net) / income;
        const common = {
          "data-financial-summary": true,
          "data-currency": row.currency,
          className,
          style,
        };
        return [
          <Stat
            key={`${row.currency}-income`}
            {...common}
            data-measure="income"
            label={label(t("reports.moneyIn"), row.currency)}
            prefix={currencySymbol(row.currency)}
            value={<Figure value={row.income} />}
            note={
              months === undefined
                ? undefined
                : t("reports.cashFlow.monthsWithData", { count: months })
            }
          />,
          <Stat
            key={`${row.currency}-expenses`}
            {...common}
            data-measure="expenses"
            label={label(t("reports.moneyOut"), row.currency)}
            prefix={currencySymbol(row.currency)}
            value={<Figure value={row.expenses} />}
            note={t("reports.cashFlow.transfersLeftOut")}
          />,
          <Stat
            key={`${row.currency}-net`}
            {...common}
            data-measure="net"
            label={label(t("reports.net"), row.currency)}
            value={
              <data
                value={toDecimalString(row.net)}
                data-negative={row.net.amount < 0n || undefined}
              >
                <Amount
                  flow={row.net.amount < 0n ? "out" : "in"}
                  currency={currencySymbol(row.currency)}
                  value={`${row.net.amount < 0n ? "−" : ""}${formatAmountValue(row.net)}`}
                />
              </data>
            }
          />,
          <Stat
            key={`${row.currency}-rate`}
            {...common}
            data-measure="savings-rate"
            label={label(t("reports.savingsRate"), row.currency)}
            content={rate === undefined ? "empty" : undefined}
            value={rate === undefined ? t("reports.cashFlow.noRate") : formatRate(rate)}
            unit={rate === undefined ? undefined : "%"}
          />,
        ];
      })}
    </>
  );
}

function Figure({ value }: { value: Money }) {
  return (
    <data value={toDecimalString(value)} data-negative={value.amount < 0n || undefined}>
      {value.amount < 0n ? "−" : ""}
      {formatAmountValue(value)}
    </data>
  );
}

function formatRate(ratio: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })
    .format(ratio * 100)
    .replace("-", "−");
}
