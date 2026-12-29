import { describe, expect, test } from "vitest";

import {
  formatCompactMoney,
  formatDayMonth,
  formatDayRange,
  formatLocalDate,
  formatMoney,
  formatMonth,
  formatWeekdayDayMonth,
} from "./format";

const nbsp = " ";

describe("formatMoney", () => {
  test("formats minor units in Brazilian style", () => {
    expect(formatMoney({ amount: -123_456n, currency: "BRL" })).toBe(`-R$${nbsp}1.234,56`);
  });

  test("keeps every digit of amounts beyond float precision", () => {
    expect(formatMoney({ amount: 9_007_199_254_740_993n, currency: "BRL" })).toBe(
      `R$${nbsp}90.071.992.547.409,93`,
    );
  });
});

describe("formatCompactMoney", () => {
  test("shortens large axis values", () => {
    expect(formatCompactMoney(1_700_000, "BRL")).toBe(`R$${nbsp}1,7${nbsp}mi`);
  });
});

describe("formatLocalDate", () => {
  test("keeps the calendar day whatever the runtime's time zone", () => {
    expect(formatLocalDate("2026-11-05")).toBe("05/11/2026");
  });
});

describe("formatMonth", () => {
  test("names the month and year", () => {
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatMonth("2026-09")).toBe("Sep 2026");
  });
});

describe("formatDayMonth", () => {
  test("writes the day and the month's English name", () => {
    expect(formatDayMonth("2026-11-01")).toBe("1 Nov");
    expect(formatDayMonth("2026-11-01", { style: "long", year: true })).toBe("1 November 2026");
  });
});

describe("formatDayRange", () => {
  test("writes the month once for days in one month", () => {
    expect(formatDayRange({ from: "2026-12-01", to: "2026-12-16" })).toBe("1–16 Dec");
    expect(
      formatDayRange({ from: "2026-12-01", to: "2026-12-16" }, { style: "long", year: true }),
    ).toBe("1–16 December 2026");
  });

  test("writes both months across a month's end, and one day alone", () => {
    expect(formatDayRange({ from: "2026-11-28", to: "2026-12-04" })).toBe("28 Nov – 4 Dec");
    expect(formatDayRange({ from: "2025-12-28", to: "2026-01-04" }, { year: true })).toBe(
      "28 Dec 2025 – 4 Jan 2026",
    );
    expect(formatDayRange({ from: "2026-12-16", to: "2026-12-16" })).toBe("16 Dec");
  });
});

describe("formatWeekdayDayMonth", () => {
  test("names the weekday before the day and month, with no comma", () => {
    expect(formatWeekdayDayMonth("2026-12-02")).toBe("Wed 2 Dec");
    expect(formatWeekdayDayMonth("2026-09-14")).toBe("Mon 14 Sep");
  });
});
