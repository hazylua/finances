import { ChartContainer, LineChart } from "../charts";
import type { DailyNetPosition, MonthSpending } from "../reports/ui";
import type { LocalDate } from "../shared/dates";
import {
  formatCompactNumber,
  formatAmountValue,
  formatDayMonth,
  formatLocalDate,
  formatMajorUnits,
  formatMoney,
} from "../shared/format";
import { t } from "../shared/i18n";
import { currencyFractionDigits, toDecimalString, toMajorUnits, type Money } from "../shared/money";
import {
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableNumber,
  TableRow,
} from "../shared/self";

const FULL_HISTORY_DAYS = 366;
const DAYS_PER_WEEK = 7;

const MIN_TICK_GAP = 0.12;
const TICK_LABEL_WIDTH = 60;

export function dayTicks(dates: readonly LocalDate[], plotWidth?: number): LocalDate[] {
  const first = dates[0];
  const last = dates.at(-1);
  if (first === undefined || last === undefined) return [];
  if (first === last) return [first];
  const withMid = dates.length <= 92;
  const share =
    plotWidth === undefined ? MIN_TICK_GAP : Math.max(MIN_TICK_GAP, TICK_LABEL_WIDTH / plotWidth);
  const gap = Math.max(1, Math.round(dates.length * share));
  const inner = dates.filter((date, index) => {
    const day = date.slice(8);
    if (day !== "01" && !(withMid && day === "15")) return false;
    return index >= gap && dates.length - 1 - index >= gap;
  });
  return [first, ...inner, last];
}

export function NetPositionChart({ daily }: { daily: readonly DailyNetPosition[] }) {
  return (
    <>
      {daily.map(({ currency, start, points }) => {
        const xs = points.map((point) => ({
          key: point.date,
          label: formatDayMonth(point.date),
        }));
        const dates = points.map((point) => point.date);
        const name = t("overview.netPosition.daily");
        const title = daily.length > 1 ? t("shared.withCurrency", { label: name, currency }) : name;
        return (
          <ChartContainer
            key={currency}
            title={title}
            titleHidden
            flow="balance"
            tableToggle="head"
            table={
              <Table columns={1} frame="on-sheet">
                <TableHead>
                  <TableHeadName>{t("charts.day")}</TableHeadName>
                  <TableHeadNumber>{t("reports.netPosition")}</TableHeadNumber>
                </TableHead>
                <tbody>
                  {points.toReversed().map((point) => (
                    <TableRow key={point.date} name={formatLocalDate(point.date)}>
                      <TableNumber>
                        <data value={toDecimalString(point.balance)}>
                          {formatMoney(point.balance)}
                        </data>
                      </TableNumber>
                    </TableRow>
                  ))}
                </tbody>
              </Table>
            }
          >
            {(width) => (
              <LineChart
                xs={xs}
                series={[
                  {
                    key: "net",
                    label: t("reports.netPosition"),
                    points: points.map((point) => ({
                      x: point.date,
                      value: toMajorUnits(point.balance),
                    })),
                  },
                ]}
                width={width}
                height={176}
                margin={{ top: 8, bottom: 24, left: 56 }}
                curve="step"
                area
                tickCount={3}
                xTicks={dayTicks(dates, width - 120)}
                endLabel={(value) => formatCompactNumber(value)}
                historyStart={points.length < FULL_HISTORY_DAYS ? start : undefined}
                label={title}
                formatValue={(value) => formatMajorUnits(value, currency)}
                formatTick={(value) => formatCompactNumber(value)}
              />
            )}
          </ChartContainer>
        );
      })}
    </>
  );
}

function dayPoints(values: readonly Money[]) {
  return values.map((value, index) => ({ x: String(index + 1), value: toMajorUnits(value) }));
}

export function SpendingByDayChart({
  spending,
  today,
  monthName,
  lastMonthName,
}: {
  spending: readonly MonthSpending[];
  today: LocalDate;
  monthName: string;
  lastMonthName: string;
}) {
  return (
    <>
      {spending.map(({ currency, current, previous }) => {
        const days = Math.max(current.length, previous.length);
        const xs = Array.from({ length: days }, (_, index) => ({
          key: String(index + 1),
          label: String(index + 1),
        }));
        const name = t("overview.spending.daily");
        const title =
          spending.length > 1 ? t("shared.withCurrency", { label: name, currency }) : name;
        return (
          <ChartContainer
            key={currency}
            title={title}
            titleHidden
            flow="out"
            tableToggle="head"
            className="chart-against-last-month"
            table={
              <Table columns={2} frame="on-sheet">
                <TableHead>
                  <TableHeadName>{t("charts.day")}</TableHeadName>
                  <TableHeadNumber>{monthName}</TableHeadNumber>
                  <TableHeadNumber>{lastMonthName}</TableHeadNumber>
                </TableHead>
                <tbody>
                  {xs.map(({ key }, index) => (
                    <TableRow key={key} name={key}>
                      <TableNumber>
                        {current[index] === undefined ? "–" : formatAmountValue(current[index])}
                      </TableNumber>
                      <TableNumber>
                        {previous[index] === undefined ? "–" : formatAmountValue(previous[index])}
                      </TableNumber>
                    </TableRow>
                  ))}
                </tbody>
              </Table>
            }
          >
            {(width) => (
              <LineChart
                xs={xs}
                series={[
                  { key: "current", label: monthName, points: dayPoints(current) },
                  { key: "previous", label: lastMonthName, points: dayPoints(previous) },
                ]}
                width={width}
                height={200}
                margin={{ top: 8, bottom: 24, left: 56 }}
                xTicks={xs.filter((_, index) => index % DAYS_PER_WEEK === 0).map((x) => x.key)}
                endLabel={(value) =>
                  formatAmountValue({
                    amount: BigInt(Math.round(value * 10 ** currencyFractionDigits(currency))),
                    currency,
                  })
                }
                endLabelAt="above"
                tickCount={3}
                marker={{ x: String(Number(today.slice(8))), label: t("overview.spending.today") }}
                label={title}
                formatValue={(value) => formatMajorUnits(value, currency)}
                formatTick={(value) => formatCompactNumber(value)}
              />
            )}
          </ChartContainer>
        );
      })}
    </>
  );
}
