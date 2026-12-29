import { describe, expect, test } from "vitest";

import {
  BAR_GAP,
  MAX_BAR_THICKNESS,
  barListLayout,
  barPath,
  columnLayout,
  lineLayout,
} from "./layout";

describe("barPath", () => {
  test("rounds the top of a column and keeps its base square", () => {
    expect(barPath({ x: 0, y: 0, width: 10, height: 20 }, "top")).toBe(
      "M0,20V4A4,4 0 0 1 4,0H6A4,4 0 0 1 10,4V20Z",
    );
  });

  test("rounds the right end of a horizontal bar", () => {
    expect(barPath({ x: 0, y: 0, width: 20, height: 10 }, "right")).toBe(
      "M0,0H16A4,4 0 0 1 20,4V6A4,4 0 0 1 16,10H0Z",
    );
  });

  test("shrinks the radius for a bar shorter than it", () => {
    expect(barPath({ x: 0, y: 8, width: 10, height: 2 }, "top")).toBe(
      "M0,10V10A2,2 0 0 1 2,8H8A2,2 0 0 1 10,10V10Z",
    );
  });

  test("draws nothing for a bar with no height", () => {
    expect(barPath({ x: 0, y: 0, width: 10, height: 0 }, "top")).toBe("");
  });
});

describe("columnLayout", () => {
  const margin = { top: 10, right: 0, bottom: 30, left: 60 };
  const groups = [
    { key: "2026-11", label: "Nov", values: [863_724, 424_474] },
    { key: "2026-12", label: "Dec", values: [500_000, 6_790] },
  ];

  test("caps column thickness and separates neighbors by the gap", () => {
    const layout = columnLayout(groups, { width: 660, height: 240 }, margin);
    const [income, expenses] = layout.bars;

    expect(income?.width).toBe(MAX_BAR_THICKNESS);
    expect((expenses?.x ?? 0) - ((income?.x ?? 0) + (income?.width ?? 0))).toBe(BAR_GAP);
  });

  test("centers each group's columns on its label", () => {
    const layout = columnLayout(groups, { width: 660, height: 240 }, margin);
    const [first] = layout.groups;
    const [income, expenses] = layout.bars;

    expect(((income?.x ?? 0) + (expenses?.x ?? 0) + (expenses?.width ?? 0)) / 2).toBeCloseTo(
      first?.center ?? 0,
      1,
    );
  });

  test("starts every column at the zero line, tallest reaching the plot's top", () => {
    const layout = columnLayout(groups, { width: 660, height: 240 }, margin);

    for (const bar of layout.bars) {
      expect(bar.y + bar.height).toBeCloseTo(layout.baseline, 1);
    }
    expect(layout.ticks.at(-1)?.y).toBe(10);
    expect(layout.ticks[0]).toEqual({ value: 0, y: 210 });
  });

  test("hangs negative values below the zero line with a rounded bottom", () => {
    const layout = columnLayout(
      [{ key: "a", label: "A", values: [100, -50] }],
      { width: 200, height: 160 },
      { top: 0, right: 0, bottom: 0, left: 0 },
    );
    const negative = layout.bars[1];

    expect(negative?.y).toBe(layout.baseline);
    expect(negative?.path).toMatch(/^M[\d.]+,[\d.]+H/);
  });

  test("gives each group a hit area as wide as its band and as tall as the plot", () => {
    const layout = columnLayout(groups, { width: 660, height: 240 }, margin);

    expect(layout.groups.map((group) => group.hitArea)).toEqual([
      { x: 60, y: 10, width: 300, height: 200 },
      { x: 360, y: 10, width: 300, height: 200 },
    ]);
  });

  test("keeps a usable scale when every value is zero", () => {
    const layout = columnLayout(
      [{ key: "a", label: "A", values: [0] }],
      { width: 100, height: 100 },
      { top: 0, right: 0, bottom: 0, left: 0 },
    );

    expect(layout.baseline).toBe(100);
    expect(layout.bars[0]?.path).toBe("");
  });
});

describe("barListLayout", () => {
  const items = [
    { key: "rent", label: "Rent", value: 2_500 },
    { key: "fuel", label: "Fuel", value: 835.5 },
  ];

  test("stacks rows with the label above each bar", () => {
    const layout = barListLayout(items, 504);

    expect(layout.height).toBe(96);
    expect(layout.rows.map((row) => [row.labelY, row.bar.y])).toEqual([
      [14, 20],
      [62, 68],
    ]);
  });

  test("puts an earlier period's bar under each bar, on the same scale", () => {
    const layout = barListLayout(
      [
        { key: "rent", label: "Rent", value: 2_000, previous: 2_500 },
        { key: "fuel", label: "Fuel", value: 500 },
      ],
      504,
    );
    const [rent, fuel] = layout.rows;

    expect(layout.height).toBe(132);
    expect(rent?.bar).toEqual({ x: 0, y: 20, width: 320, height: 16 });
    expect(rent?.comparison?.bar).toEqual({ x: 0, y: 20 + 16 + BAR_GAP, width: 400, height: 16 });
    expect(fuel?.comparison?.bar).toEqual({
      x: 0,
      y: 66 + 20 + 16 + BAR_GAP,
      width: 0,
      height: 16,
    });
  });

  test("leaves room past the longest bar for its value", () => {
    const layout = barListLayout(items, 504);
    const [rent] = layout.rows;

    expect(rent?.bar).toEqual({ x: 0, y: 20, width: 400, height: 16 });
    expect(rent?.valueLabel).toEqual({ x: 406, y: 28, anchor: "start" });
  });

  test("grows negative values left of the zero line, with the value on their left", () => {
    const layout = barListLayout(
      [
        { key: "a", label: "A", value: 100 },
        { key: "b", label: "B", value: -100 },
      ],
      408,
    );
    const negative = layout.rows[1];

    expect(layout.baseline).toBe(204);
    expect(negative?.bar.x).toBe(104);
    expect(negative?.valueLabel.anchor).toBe("end");
  });
});

describe("lineLayout", () => {
  const months = ["2026-09", "2026-10", "2026-11", "2026-12"].map((key) => ({ key, label: key }));
  const margin = { top: 0, right: 0, bottom: 0, left: 0 };

  test("spreads x positions evenly, with half a step of room at each end", () => {
    const layout = lineLayout(months, [], { width: 400, height: 100 }, margin);

    expect(layout.xs.map((item) => item.x)).toEqual([50, 150, 250, 350]);
    expect(layout.xs[0]?.hitArea).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  test("breaks the line where a series skips a position", () => {
    const layout = lineLayout(
      months,
      [
        {
          key: "card",
          points: [
            { x: "2026-09", value: 0 },
            { x: "2026-10", value: 100 },
            { x: "2026-12", value: 50 },
          ],
        },
      ],
      { width: 400, height: 100 },
      margin,
    );

    expect(layout.series[0]?.path).toBe("M50,100L150,0M350,50");
  });

  test("holds each value until the next position as a step, and still breaks at gaps", () => {
    const layout = lineLayout(
      months,
      [
        {
          key: "net",
          points: [
            { x: "2026-09", value: 0 },
            { x: "2026-10", value: 100 },
            { x: "2026-12", value: 50 },
          ],
        },
      ],
      { width: 400, height: 100 },
      margin,
      5,
      "step",
    );

    expect(layout.series[0]?.path).toBe("M50,100H150V0M350,50");
  });

  test("centers a single month and keeps a usable scale for a flat line", () => {
    const layout = lineLayout(
      [{ key: "2026-12", label: "Dec" }],
      [{ key: "net", points: [{ x: "2026-12", value: 500 }] }],
      { width: 400, height: 100 },
      margin,
    );

    expect(layout.xs.map((item) => item.x)).toEqual([200]);
    expect(layout.series[0]?.path).toBe("M200,50");
    expect(layout.ticks.length).toBeGreaterThan(1);
  });

  test("draws nothing for no series", () => {
    const layout = lineLayout(months, [], { width: 400, height: 100 }, margin);

    expect(layout.series).toEqual([]);
    expect(layout.ticks.length).toBeGreaterThan(1);
  });

  test("spans the data instead of starting at zero", () => {
    const layout = lineLayout(
      months,
      [
        {
          key: "net",
          points: [
            { x: "2026-09", value: 9_000 },
            { x: "2026-10", value: 10_000 },
          ],
        },
      ],
      { width: 400, height: 100 },
      margin,
    );

    expect(layout.ticks.map((tick) => tick.value)).toEqual([
      9_000, 9_200, 9_400, 9_600, 9_800, 10_000,
    ]);
  });
});
