import { z } from "./zod";

const MS_PER_DAY = 86_400_000;

export const localDateSchema = z.iso.date();

export type LocalDate = z.infer<typeof localDateSchema>;

export function monthOf(date: LocalDate): string {
  return date.slice(0, 7);
}

export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / MS_PER_DAY;
}

export const REPORTING_TIME_ZONE = "America/Sao_Paulo";

const YYYY_MM_DD_LOCALE = "en-CA";

export function todayIn(timeZone: string, now: Date): LocalDate {
  return new Intl.DateTimeFormat(YYYY_MM_DD_LOCALE, {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export type DateRange = { from?: LocalDate | undefined; to?: LocalDate | undefined };

export type DatePreset = {
  key: "this-month" | "last-month" | "last-3-months" | "this-year";
  from: LocalDate;
  to: LocalDate;
};

export function datePresets(today: LocalDate): DatePreset[] {
  const month = monthOf(today);
  const year = today.slice(0, 4);
  return [
    { key: "this-month", from: firstDay(month), to: lastDay(month) },
    {
      key: "last-month",
      from: firstDay(addMonths(month, -1)),
      to: lastDay(addMonths(month, -1)),
    },
    {
      key: "last-3-months",
      from: firstDay(addMonths(month, -2)),
      to: lastDay(month),
    },
    { key: "this-year", from: `${year}-01-01`, to: `${year}-12-31` },
  ];
}

export function addMonths(month: string, count: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

export type ClosedDateRange = { from: LocalDate; to: LocalDate };

export function addDays(date: LocalDate, count: number): LocalDate {
  return new Date(Date.parse(date) + count * MS_PER_DAY).toISOString().slice(0, 10);
}

export function monthRange(month: string): ClosedDateRange {
  return { from: firstDay(month), to: lastDay(month) };
}

export function monthsIn(range: ClosedDateRange): string[] {
  const months: string[] = [];
  for (let month = monthOf(range.from); month <= monthOf(range.to); month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

export function previousPeriod(range: ClosedDateRange): ClosedDateRange {
  if (range.from.endsWith("-01")) {
    return shiftMonths(range, -monthsIn(range).length);
  }
  const days = daysBetween(range.from, range.to) + 1;
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
}

export function sameRangeLastYear(range: ClosedDateRange): ClosedDateRange {
  return shiftMonths(range, -12);
}

function shiftMonths(range: ClosedDateRange, count: number): ClosedDateRange {
  const shift = (date: LocalDate): LocalDate => {
    const month = addMonths(monthOf(date), count);
    const last = lastDay(month);
    if (date === lastDay(monthOf(date))) {
      return last;
    }
    const day = `${month}-${date.slice(8)}`;
    return day > last ? last : day;
  };
  return { from: shift(range.from), to: shift(range.to) };
}

function firstDay(month: string): LocalDate {
  return `${month}-01`;
}

function lastDay(month: string): LocalDate {
  const next = new Date(`${addMonths(month, 1)}-01T00:00:00Z`);
  next.setUTCDate(0);
  return next.toISOString().slice(0, 10);
}
