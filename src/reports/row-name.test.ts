import { describe, expect, test } from "vitest";

import { customReportRowName } from "./row-name";
import { OTHER_ROW_KEY } from "./rules";

describe("customReportRowName", () => {
  test("uses the row's own name when it has one", () => {
    expect(customReportRowName({ key: "rent", label: "Rent" }, "category")).toBe("Rent");
  });

  test("names a row without a label by what it groups", () => {
    const unnamed = { key: "", label: null };
    expect(customReportRowName(unnamed, "category")).toBe("No category");
    expect(customReportRowName(unnamed, "institution")).toBe("Unknown institution");
    expect(customReportRowName(unnamed, "merchant")).toBe("No description");
  });

  test("writes a month row as a date", () => {
    expect(customReportRowName({ key: "2026-11", label: "2026-11" }, "month")).toBe("Nov 2026");
  });

  test("counts the groups folded into the last row", () => {
    const folded = { key: OTHER_ROW_KEY, label: null, foldedGroups: 6 };
    expect(customReportRowName(folded, "merchant")).toBe("6 others");
  });
});
