import type { CSSProperties } from "react";

import { CategoryName } from "../categories/ui";
import { appUrl } from "../shared/app-url";
import { t } from "../shared/i18n";
import {
  ButtonLink,
  Chip,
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
} from "../shared/self";
import type { LocalDate } from "../shared/dates";
import { formatLocalDate, formatMoney } from "../shared/format";
import { toDecimalString, type Money } from "../shared/money";
import { filterToSearchParams } from "../transactions/ui";
import type { RecurringPayment, RecurringPaymentsReport } from "./rules";

export type RecurringPaymentsProps = {
  report: RecurringPaymentsReport;
  today: LocalDate;
  categoryNames: Readonly<Record<string, string>>;
  accountNames: Readonly<Record<string, string>>;
  className?: string;
  style?: CSSProperties;
};

export function RecurringPayments({
  report,
  today,
  categoryNames,
  accountNames,
  className,
  style,
}: RecurringPaymentsProps) {
  if (report.payments.length === 0) {
    return (
      <div data-recurring-payments-empty className={className} style={style}>
        <Section title={t("reports.recurring.active")} titleId="recurring-active">
          <EmptyState
            icon="repeat"
            title={t("reports.recurring.empty")}
            action={
              <ButtonLink variant="secondary" href={appUrl("/transactions")}>
                {t("reports.recurring.viewTransactions")}
              </ButtonLink>
            }
          />
        </Section>
      </div>
    );
  }
  const active = report.payments.filter((payment) => payment.active);
  const stopped = report.payments.filter((payment) => !payment.active);
  const names = { categoryNames, accountNames };

  return (
    <div data-recurring-payments className={className} style={style}>
      <Section
        title={t("reports.cashFlow.summary")}
        titleId="recurring-summary"
        body="flush"
        headHidden
      >
        <div className="stats">
          {report.totals.flatMap((total) => {
            const named = (label: string) =>
              report.totals.length > 1
                ? t("shared.inCurrency", { label, currency: total.currency })
                : label;
            return [
              <Stat
                key={`${total.currency}-monthly`}
                data-currency={total.currency}
                data-measure="monthly"
                label={named(t("reports.recurring.perMonth"))}
                value={<Amount value={total.monthlyCost} />}
              />,
              <Stat
                key={`${total.currency}-yearly`}
                data-currency={total.currency}
                data-measure="yearly"
                label={named(t("reports.recurring.perYear"))}
                value={<Amount value={total.yearlyCost} />}
              />,
              <Stat
                key={`${total.currency}-count`}
                data-currency={total.currency}
                data-measure="count"
                label={named(t("reports.recurring.activePayments"))}
                value={total.activeCount}
              />,
            ];
          })}
        </div>
      </Section>
      <Section
        title={t("reports.recurring.active")}
        titleId="recurring-active"
        body={active.length === 0 ? undefined : "flush"}
      >
        {active.length === 0 ? (
          <p className="muted">{t("reports.recurring.noActive")}</p>
        ) : (
          <PaymentTable payments={active} today={today} {...names} />
        )}
      </Section>
      {stopped.length === 0 ? null : (
        <Section title={t("reports.recurring.stopped")} titleId="recurring-stopped">
          <PaymentTable
            payments={stopped}
            today={today}
            caption={t("reports.recurring.stoppedNote")}
            {...names}
          />
        </Section>
      )}
    </div>
  );
}

function PaymentTable({
  payments,
  today,
  caption,
  categoryNames,
  accountNames,
}: {
  payments: readonly RecurringPayment[];
  today: LocalDate;
  caption?: string;
  categoryNames: Readonly<Record<string, string>>;
  accountNames: Readonly<Record<string, string>>;
}) {
  return (
    <Table data-recurring-payment-table columns={5} look="desk" frame="on-sheet" caption={caption}>
      <TableHead>
        <TableHeadName>{t("reports.recurring.merchant")}</TableHeadName>
        <TableHeadCell>{t("categories.category")}</TableHeadCell>
        <TableHeadNumber>{t("reports.recurring.amount")}</TableHeadNumber>
        <TableHeadNumber>{t("reports.recurring.perYear")}</TableHeadNumber>
        <TableHeadNumber>{t("reports.recurring.lastCharge")}</TableHeadNumber>
        <TableHeadNumber>{t("reports.recurring.nextCharge")}</TableHeadNumber>
      </TableHead>
      <tbody>
        {payments.map((payment) => {
          const late = payment.active && payment.nextDate < today;
          return (
            <TableRow
              key={payment.key}
              data-payment={payment.key}
              name={
                <Link
                  tone="quiet"
                  href={appUrl(`/transactions?${filterToSearchParams(payment.filter).toString()}`)}
                  title={t("reports.recurring.chargesSince", {
                    count: payment.chargeCount,
                    date: formatLocalDate(payment.firstDate),
                  })}
                >
                  {payment.merchant}
                </Link>
              }
              detail={[
                accountNames[payment.accountId],
                t(`reports.recurring.cadences.${payment.cadence}`),
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <TableCell>
                <CategoryName categoryId={payment.categoryId}>
                  {payment.categoryId === null
                    ? t("categories.none")
                    : (categoryNames[payment.categoryId] ?? t("categories.none"))}
                </CategoryName>
              </TableCell>
              <TableNumber>
                {payment.fixedAmount ? null : "~"}
                <Amount value={payment.typicalAmount} />
              </TableNumber>
              <TableNumber>
                <Amount value={payment.yearlyCost} />
              </TableNumber>
              <TableNumber>{formatLocalDate(payment.latestDate)}</TableNumber>
              <TableNumber>
                {late ? <Chip tone="warning">{t("reports.recurring.late")}</Chip> : null}
                {payment.active
                  ? formatLocalDate(payment.nextDate)
                  : t("reports.recurring.noNextCharge")}
              </TableNumber>
            </TableRow>
          );
        })}
      </tbody>
    </Table>
  );
}

function Amount({ value }: { value: Money }) {
  return <data value={toDecimalString(value)}>{formatMoney(value)}</data>;
}
