import { Fragment } from "react";

import type { AccountOverview } from "../accounts/ui";
import { CategoryName, type Category } from "../categories/ui";
import {
  customReportRowName,
  type CashFlowTotals,
  type CustomReport,
  type DailyNetPosition,
  type MonthSpending,
  type UsualPayment,
} from "../reports/ui";
import { appUrl } from "../shared/app-url";
import { addDays, addMonths, type LocalDate } from "../shared/dates";
import {
  currencySymbol,
  formatAmountValue,
  formatDayMonth,
  formatDayRange,
  formatLocalDate,
  formatMoney,
  formatPercentChange,
} from "../shared/format";
import { t } from "../shared/i18n";
import { subtractMoney, toMajorUnits, type Money } from "../shared/money";
import {
  Amount,
  DataBar,
  Delta,
  Link,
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

const transactionsHref = (filter: Parameters<typeof filterToSearchParams>[0]) =>
  appUrl(`/transactions?${filterToSearchParams(filter).toString()}`);

function day(date: LocalDate): string {
  return formatLocalDate(date).slice(0, 5);
}

export function NetPositionFigure({
  daily,
  today,
}: {
  daily: readonly DailyNetPosition[];
  today: LocalDate;
}) {
  if (daily.length === 0) {
    return (
      <Stat
        label={t("overview.netPosition.today")}
        value={t("overview.netPosition.empty")}
        content="empty"
        note={t("overview.netPosition.emptyNote")}
        size="xl"
      />
    );
  }
  const monthStart = `${today.slice(0, 8)}01`;
  return (
    <>
      {daily.map(({ currency, start, points }) => {
        const latest = points.at(-1)?.balance ?? { amount: 0n, currency };
        const base = points.findLast((point) => point.date < monthStart) ?? points[0] ?? undefined;
        const moved = base === undefined ? undefined : subtractMoney(latest, base.balance);
        const since = base === undefined ? undefined : base.date < start ? start : base.date;
        return (
          <Stat
            key={currency}
            data-net-position
            data-currency={currency}
            size="xl"
            frame="bare"
            label={
              daily.length > 1
                ? t("shared.inCurrency", { label: t("overview.netPosition.today"), currency })
                : t("overview.netPosition.today")
            }
            labelHidden={daily.length === 1}
            prefix={currencySymbol(currency)}
            value={
              <data value={toMajorUnits(latest)} data-negative={latest.amount < 0n || undefined}>
                {latest.amount < 0n ? "−" : ""}
                {formatAmountValue(latest)}
              </data>
            }
            delta={
              moved === undefined || since === undefined || moved.amount === 0n ? undefined : (
                <Delta
                  held="stat.delta"
                  direction={moved.amount > 0n ? "up" : "down"}
                  outcome={moved.amount > 0n ? "good" : "neutral"}
                  value={t("overview.netPosition.changeSince", {
                    change: `${moved.amount > 0n ? "+" : "−"}${formatAmountValue(moved)}`,
                    date: formatDayMonth(since),
                  })}
                  word={moved.amount > 0n ? t("shared.up") : t("shared.down")}
                />
              )
            }
          />
        );
      })}
    </>
  );
}

const FLOWS = [
  { key: "income", label: "reports.moneyIn" },
  { key: "expenses", label: "reports.moneyOut" },
] as const;

export function ThisMonth({
  totals,
  previous,
}: {
  totals: readonly CashFlowTotals[];
  previous: readonly CashFlowTotals[];
}) {
  if (totals.length === 0) {
    return <p className="muted">{t("overview.thisMonth.empty")}</p>;
  }
  return (
    <div className="month-panel">
      {totals.map((row) => {
        const before = previous.find((candidate) => candidate.currency === row.currency);
        const symbol = currencySymbol(row.currency);
        return (
          <dl
            key={row.currency}
            className="month-rows"
            data-this-month
            data-currency={row.currency}
          >
            {FLOWS.map(({ key, label }) => (
              <div key={key} className="month-row" data-measure={key}>
                <dt className="muted">
                  {totals.length > 1
                    ? t("shared.inCurrency", { label: t(label), currency: row.currency })
                    : t(label)}
                </dt>
                <dd>
                  <span className="month-figure" dir="ltr">
                    <span className="month-currency">{symbol}</span>
                    {formatAmountValue(row[key])}
                  </span>
                  {before === undefined ? null : (
                    <span className="month-change">{change(row[key], before[key])}</span>
                  )}
                </dd>
              </div>
            ))}
            <div className="month-row" data-measure="net">
              <dt className="muted">{t("reports.net")}</dt>
              <dd>
                <Amount
                  flow={row.net.amount < 0n ? "out" : "in"}
                  currency={symbol}
                  value={`${row.net.amount < 0n ? "−" : ""}${formatAmountValue(row.net)}`}
                />
              </dd>
            </div>
          </dl>
        );
      })}
    </div>
  );
}

const MINUS_SIGN = "−";

function change(now: Money, before: Money): string {
  const difference = subtractMoney(now, before);
  if (difference.amount === 0n) return t("overview.thisMonth.unchanged");
  const base = toMajorUnits(before);
  const percent =
    base === 0
      ? ""
      : `${formatPercentChange(toMajorUnits(difference) / base, { significantDigits: 2 }).replace("-", MINUS_SIGN)} · `;
  return `${percent}${difference.amount < 0n ? MINUS_SIGN : "+"}${formatAmountValue(difference)}`;
}

export function SpendingByCategory({
  report,
  categories,
}: {
  report: CustomReport;
  categories: readonly Category[];
}) {
  const rows = report.rows.filter(
    (row) => row.current.amount > 0n || (row.previous?.amount ?? 0n) > 0n,
  );
  if (rows.length === 0) {
    return <p className="muted">{t("overview.spending.empty")}</p>;
  }
  const largest = Math.max(
    ...rows.flatMap((row) => [
      toMajorUnits(row.current),
      row.previous ? toMajorUnits(row.previous) : 0,
    ]),
  );
  const known = new Set(categories.map((category) => category.id));
  const periods = report.periods;
  return (
    <Table data-spending columns={3} frame="on-sheet">
      <TableHead>
        <TableHeadName>{t("categories.category")}</TableHeadName>
        <TableHeadCell data-bar-column />
        <TableHeadNumber>
          {periods ? formatDayRange(periods.current) : t("overview.spending.thisMonth")}
        </TableHeadNumber>
        <TableHeadNumber>
          {periods ? formatDayRange(periods.previous) : t("overview.spending.lastMonth")}
        </TableHeadNumber>
      </TableHead>
      <tbody>
        {rows.map((row) => {
          const categoryId = known.has(row.key) ? row.key : null;
          const name = customReportRowName(row, report.spec.groupBy);
          return (
            <TableRow
              key={`${row.currency}-${row.key}`}
              data-category={row.key}
              name={
                <CategoryName categoryId={categoryId}>
                  {row.filter ? (
                    <Link tone="quiet" href={transactionsHref(row.filter)}>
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
                  flow="out"
                  share={largest === 0 ? 0 : toMajorUnits(row.current) / largest}
                  previous={
                    row.previous && largest !== 0 ? toMajorUnits(row.previous) / largest : undefined
                  }
                />
              </TableCell>
              <TableNumber>{formatAmountValue(row.current)}</TableNumber>
              <TableNumber>{row.previous ? formatAmountValue(row.previous) : "–"}</TableNumber>
            </TableRow>
          );
        })}
      </tbody>
      <TableTotal
        name={t("shared.total")}
        values={report.totals.flatMap((total) =>
          report.totals.length > 1
            ? []
            : [
                null,
                formatAmountValue(total.current),
                total.previous ? formatAmountValue(total.previous) : "–",
              ],
        )}
      />
    </Table>
  );
}

export function AccountsTable({ accounts }: { accounts: readonly AccountOverview[] }) {
  if (accounts.length === 0) {
    return <p className="muted">{t("accounts.empty")}</p>;
  }
  const currencies = [...new Set(accounts.map((account) => account.balance.currency))];
  const institutions = [
    ...new Map(accounts.map((a) => [a.institution.id, a.institution])).values(),
  ];
  return (
    <Table data-account-list columns={1} look="desk" frame="on-sheet">
      <TableHead>
        <TableHeadName>{t("accounts.account")}</TableHeadName>
        <TableHeadNumber>
          {currencies.length === 1
            ? t("overview.accounts.balanceIn", { currency: currencySymbol(currencies[0] ?? "BRL") })
            : t("accounts.balance")}
        </TableHeadNumber>
      </TableHead>
      <tbody>
        {institutions.map((institution) => (
          <Fragment key={institution.id}>
            {accounts
              .filter((account) => account.institution.id === institution.id)
              .map((account) => (
                <TableRow
                  key={account.id}
                  data-account-kind={account.kind}
                  data-connection-status={account.connectionStatus}
                  name={
                    <Link tone="quiet" href={transactionsHref({ accountIds: [account.id] })}>
                      {account.name}
                    </Link>
                  }
                  detail={
                    <>
                      {institution.name} · {t(`accounts.kinds.${account.kind}`)}
                      {account.connectionStatus === "active"
                        ? ""
                        : ` · ${t(`overview.accounts.notUpdating.${account.connectionStatus}`)}`}
                    </>
                  }
                >
                  <TableNumber>
                    <data
                      value={toMajorUnits(account.balance)}
                      data-account-balance
                      data-negative={account.balance.amount < 0n || undefined}
                    >
                      {currencies.length === 1 ? (
                        <>
                          {account.balance.amount < 0n ? "−" : ""}
                          {formatAmountValue(account.balance)}
                        </>
                      ) : (
                        formatMoney(account.balance)
                      )}
                    </data>
                  </TableNumber>
                </TableRow>
              ))}
          </Fragment>
        ))}
      </tbody>
      {currencies.length === 1 ? (
        <TableTotal
          name={t("reports.netPosition")}
          values={[
            (() => {
              const total = accounts.reduce((sum, account) => sum + account.balance.amount, 0n);
              const money = { amount: total, currency: currencies[0] ?? "BRL" };
              return `${total < 0n ? "−" : ""}${formatAmountValue(money)}`;
            })(),
          ]}
        />
      ) : null}
    </Table>
  );
}

export function UsuallyByNow({
  payments,
  categories,
}: {
  payments: readonly UsualPayment[];
  categories: readonly Category[];
}) {
  if (payments.length === 0) {
    return (
      <p className="muted" data-usually-empty>
        {t("overview.usual.empty")}
      </p>
    );
  }
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const currencies = new Set(payments.map((payment) => payment.lastAmount.currency));
  const [currency] = currencies;
  return (
    <Table data-usually columns={1} look="desk" frame="on-sheet">
      <TableHead>
        <TableHeadName>{t("overview.usual.payment")}</TableHeadName>
        <TableHeadNumber>
          {currencies.size === 1 && currency !== undefined
            ? t("overview.usual.lastIn", { currency: currencySymbol(currency) })
            : t("overview.usual.last")}
        </TableHeadNumber>
      </TableHead>
      <tbody>
        {payments.map((payment) => (
          <TableRow
            key={`${payment.merchant}-${payment.lastDate}`}
            name={
              <CategoryName categoryId={payment.categoryId}>
                <Link tone="quiet" href={transactionsHref(payment.filter)}>
                  {payment.categoryId === null
                    ? t("categories.none")
                    : (names.get(payment.categoryId) ?? t("categories.none"))}
                </Link>
              </CategoryName>
            }
            detail={
              <span data-merchant title={payment.merchant}>
                {payment.merchant} · {day(payment.lastDate)}
              </span>
            }
          >
            <TableNumber>
              {currencies.size === 1
                ? formatAmountValue(payment.lastAmount)
                : formatMoney(payment.lastAmount)}
            </TableNumber>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

export function SpendingHeadline({
  spending,
  today,
}: {
  spending: readonly MonthSpending[];
  today: LocalDate;
}) {
  const lastMonthSameDay = (() => {
    const month = addMonths(today.slice(0, 7), -1);
    const lastDay = addDays(`${today.slice(0, 7)}-01`, -1);
    const sameDay = `${month}-${today.slice(8)}`;
    return sameDay > lastDay ? lastDay : sameDay;
  })();
  const date = formatDayMonth(lastMonthSameDay);
  return (
    <>
      {spending.map(({ currency, current, previous }) => {
        const spent = current.at(-1) ?? { amount: 0n, currency };
        const before = previous[Number(lastMonthSameDay.slice(8)) - 1] ?? previous.at(-1);
        const difference = before === undefined ? undefined : subtractMoney(spent, before);
        return (
          <p key={currency} className="spending-headline" data-spending-headline>
            <span className="month-figure" dir="ltr">
              <span className="month-currency">{currencySymbol(currency)}</span>
              {formatAmountValue(spent)}
            </span>
            <span className="muted small">
              {difference === undefined || difference.amount === 0n
                ? t("overview.spending.same", { date })
                : t(difference.amount < 0n ? "overview.spending.less" : "overview.spending.more", {
                    amount: formatAmountValue(difference),
                    date,
                  })}
            </span>
          </p>
        );
      })}
    </>
  );
}
