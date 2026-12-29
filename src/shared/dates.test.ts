import { describe, expect, test } from "vitest";

import {
  addDays,
  datePresets,
  daysBetween,
  localDateSchema,
  monthOf,
  monthsIn,
  previousPeriod,
  sameRangeLastYear,
  todayIn,
} from "./dates";

describe("dates", () => {
  test("counts days across month and year ends", () => {
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });

  test("counts the leap day", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
  });

  test("ignores argument order", () => {
    expect(daysBetween("2026-12-05", "2026-12-02")).toBe(3);
  });

  test("takes the month of a date", () => {
    expect(monthOf("2026-12-31")).toBe("2026-12");
  });

  test("schema rejects timestamps and impossible dates", () => {
    expect(localDateSchema.safeParse("2026-12-02T10:00:00Z").success).toBe(false);
    expect(localDateSchema.safeParse("2026-02-30").success).toBe(false);
  });
});

describe("todayIn", () => {
  test("uses the time zone's calendar day", () => {
    expect(todayIn("America/Sao_Paulo", new Date("2026-12-03T01:30:00Z"))).toBe("2026-12-02");
  });
});

describe("datePresets", () => {
  test("covers whole months relative to today", () => {
    expect(datePresets("2026-03-15").map(({ key, from, to }) => [key, from, to])).toEqual([
      ["this-month", "2026-03-01", "2026-03-31"],
      ["last-month", "2026-02-01", "2026-02-28"],
      ["last-3-months", "2026-01-01", "2026-03-31"],
      ["this-year", "2026-01-01", "2026-12-31"],
    ]);
  });

  test("crosses into the previous year", () => {
    expect(datePresets("2026-01-10")[1]).toMatchObject({ from: "2025-12-01", to: "2025-12-31" });
  });
});

describe("addDays", () => {
  test("crosses month and leap-year boundaries", () => {
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("monthsIn", () => {
  test("lists every month the range touches, across a year end", () => {
    expect(monthsIn({ from: "2025-11-20", to: "2026-02-03" })).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});

describe("previousPeriod", () => {
  test("compares a whole month with the whole month before, whatever their lengths", () => {
    expect(previousPeriod({ from: "2026-11-01", to: "2026-11-30" })).toEqual({
      from: "2026-10-01",
      to: "2026-10-31",
    });
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-31" })).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });

  test("compares month to date with the same days of the month before", () => {
    expect(previousPeriod({ from: "2026-12-01", to: "2026-12-03" })).toEqual({
      from: "2026-11-01",
      to: "2026-11-03",
    });
  });

  test("clamps a day the shorter month lacks to its last day", () => {
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-30" })).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });

  test("compares several whole months with as many months before", () => {
    expect(previousPeriod({ from: "2026-10-01", to: "2026-12-31" })).toEqual({
      from: "2026-07-01",
      to: "2026-09-30",
    });
  });

  test("crosses back into the previous year", () => {
    expect(previousPeriod({ from: "2027-01-01", to: "2027-01-31" })).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(previousPeriod({ from: "2027-01-01", to: "2027-03-31" })).toEqual({
      from: "2026-10-01",
      to: "2026-12-31",
    });
    expect(previousPeriod({ from: "2027-01-05", to: "2027-01-10" })).toEqual({
      from: "2026-12-30",
      to: "2027-01-04",
    });
  });

  test("compares a single day with the day before", () => {
    expect(previousPeriod({ from: "2026-12-15", to: "2026-12-15" })).toEqual({
      from: "2026-12-14",
      to: "2026-12-14",
    });
  });

  test("compares any other range with as many days just before it", () => {
    expect(previousPeriod({ from: "2026-01-15", to: "2026-02-14" })).toEqual({
      from: "2025-12-15",
      to: "2026-01-14",
    });
  });
});

describe("sameRangeLastYear", () => {
  test("moves both ends back a year", () => {
    expect(sameRangeLastYear({ from: "2026-11-01", to: "2026-11-30" })).toEqual({
      from: "2025-11-01",
      to: "2025-11-30",
    });
  });

  test("turns February 29 into the 28th, and keeps a month end at the month end", () => {
    expect(sameRangeLastYear({ from: "2024-02-29", to: "2024-02-29" })).toEqual({
      from: "2023-02-28",
      to: "2023-02-28",
    });
    expect(sameRangeLastYear({ from: "2025-02-01", to: "2025-02-28" })).toEqual({
      from: "2024-02-01",
      to: "2024-02-29",
    });
  });
});
