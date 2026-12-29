import type { LocalDate } from "./dates";
import { currencyFractionDigits, negateMoney, toDecimalString, type Money } from "./money";

export const DISPLAY_LOCALE = "pt-BR";

const formats = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

function numberFormat(key: string, create: () => Intl.NumberFormat): Intl.NumberFormat {
  const cached = formats.get(key);
  if (cached instanceof Intl.NumberFormat) return cached;
  const created = create();
  formats.set(key, created);
  return created;
}

function dateFormat(key: string, create: () => Intl.DateTimeFormat): Intl.DateTimeFormat {
  const cached = formats.get(key);
  if (cached instanceof Intl.DateTimeFormat) return cached;
  const created = create();
  formats.set(key, created);
  return created;
}

export function formatMoney(value: Money, locale = DISPLAY_LOCALE): string {
  return numberFormat(
    `money ${locale} ${value.currency}`,
    () => new Intl.NumberFormat(locale, { style: "currency", currency: value.currency }),
  ).format(toDecimalString(value));
}

export function formatMoneyChange(value: Money, locale = DISPLAY_LOCALE): string {
  return numberFormat(
    `money change ${locale} ${value.currency}`,
    () =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: value.currency,
        signDisplay: "exceptZero",
      }),
  ).format(toDecimalString(value));
}

export function formatMajorUnits(
  majorUnits: number,
  currency: string,
  locale = DISPLAY_LOCALE,
): string {
  return numberFormat(
    `money ${locale} ${currency}`,
    () => new Intl.NumberFormat(locale, { style: "currency", currency }),
  ).format(majorUnits);
}

export function formatCompactNumber(majorUnits: number, locale = DISPLAY_LOCALE): string {
  return numberFormat(
    `compact number ${locale}`,
    () => new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 3 }),
  ).format(majorUnits);
}

export function formatCompactMoney(
  majorUnits: number,
  currency: string,
  locale = DISPLAY_LOCALE,
): string {
  return numberFormat(
    `compact ${locale} ${currency}`,
    () => new Intl.NumberFormat(locale, { style: "currency", currency, notation: "compact" }),
  ).format(majorUnits);
}

export function formatLocalDate(date: LocalDate, locale = DISPLAY_LOCALE): string {
  // A date-only string parses as UTC midnight, so it is formatted in UTC to keep its day:
  // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/parse#using_date.parse
  return dateFormat(
    `date ${locale}`,
    () => new Intl.DateTimeFormat(locale, { timeZone: "UTC" }),
  ).format(Date.parse(date));
}

const WORDS_LOCALE = "en-GB";

const threeLetterSeptember = (text: string) => text.replace("Sept", "Sep");

function wordsDate(date: LocalDate, style: "short" | "long", withYear: boolean): string {
  const text = dateFormat(
    `words ${style} ${withYear}`,
    () =>
      new Intl.DateTimeFormat(WORDS_LOCALE, {
        timeZone: "UTC",
        day: "numeric",
        month: style,
        ...(withYear ? { year: "numeric" } : {}),
      }),
  ).format(Date.parse(date));
  return style === "short" ? threeLetterSeptember(text) : text;
}

export function formatDayMonth(
  date: LocalDate,
  { style = "short", year = false }: { style?: "short" | "long"; year?: boolean } = {},
): string {
  return wordsDate(date, style, year);
}

export function formatWeekdayDayMonth(date: LocalDate): string {
  const text = dateFormat(
    "words weekday",
    () =>
      new Intl.DateTimeFormat(WORDS_LOCALE, {
        timeZone: "UTC",
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
  ).format(Date.parse(date));
  return threeLetterSeptember(text).replace(",", "");
}

export function formatDayRange(
  range: { from: LocalDate; to: LocalDate },
  { style = "short", year = false }: { style?: "short" | "long"; year?: boolean } = {},
): string {
  const { from, to } = range;
  if (from === to) return wordsDate(from, style, year);
  const yearSuffix = year ? ` ${to.slice(0, 4)}` : "";
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return `${Number(from.slice(8))}–${wordsDate(to, style, false)}${yearSuffix}`;
  }
  const fromWithYear = year && from.slice(0, 4) !== to.slice(0, 4);
  return `${wordsDate(from, style, fromWithYear)} – ${wordsDate(to, style, false)}${yearSuffix}`;
}

export function formatMonthName(month: string): string {
  return dateFormat(
    "words month",
    () => new Intl.DateTimeFormat(WORDS_LOCALE, { timeZone: "UTC", month: "long" }),
  ).format(Date.parse(`${month}-01`));
}

export function formatDateRange(
  range: { from: LocalDate; to: LocalDate },
  locale = DISPLAY_LOCALE,
) {
  return `${formatLocalDate(range.from, locale)} – ${formatLocalDate(range.to, locale)}`;
}

export function formatPercentChange(
  ratio: number,
  {
    significantDigits,
    locale = DISPLAY_LOCALE,
  }: { significantDigits?: number; locale?: string } = {},
): string {
  return numberFormat(
    `change ${locale} ${significantDigits ?? "whole"}`,
    () =>
      new Intl.NumberFormat(locale, {
        style: "percent",
        signDisplay: "exceptZero",
        ...(significantDigits === undefined
          ? { maximumFractionDigits: 0 }
          : { maximumSignificantDigits: significantDigits }),
      }),
  ).format(ratio);
}

export function formatMonth(month: string): string {
  return formatMonthShort(month, { year: true });
}

export function formatMonthShort(month: string, { year = false }: { year?: boolean } = {}): string {
  const text = dateFormat(
    `words month short ${year}`,
    () =>
      new Intl.DateTimeFormat(WORDS_LOCALE, {
        timeZone: "UTC",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
      }),
  ).format(Date.parse(`${month}-01`));
  return threeLetterSeptember(text);
}

export function formatAmountValue(value: Money, locale = DISPLAY_LOCALE): string {
  const digits = currencyFractionDigits(value.currency);
  return numberFormat(
    `amount ${locale} ${digits}`,
    () =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
  ).format(toDecimalString(value.amount < 0n ? negateMoney(value) : value));
}

export function currencySymbol(currency: string, locale = DISPLAY_LOCALE): string {
  const parts = numberFormat(
    `money ${locale} ${currency}`,
    () => new Intl.NumberFormat(locale, { style: "currency", currency }),
  ).formatToParts(0);
  return parts.find((p) => p.type === "currency")?.value ?? currency;
}

export function formatRecentTime(at: Date, now: Date, timeZone: string, locale = DISPLAY_LOCALE) {
  const day = dateFormat(
    `day ${locale} ${timeZone}`,
    () => new Intl.DateTimeFormat(locale, { timeZone, day: "2-digit", month: "2-digit" }),
  );
  if (day.format(at) !== day.format(now)) return day.format(at);
  return dateFormat(
    `time ${locale} ${timeZone}`,
    () => new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit" }),
  ).format(at);
}
