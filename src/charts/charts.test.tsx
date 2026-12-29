import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { BarChart } from "./BarChart";
import { ChartContainer } from "./ChartContainer";
import { ColumnChart } from "./ColumnChart";
import { LineChart } from "./LineChart";

const format = (value: number) => `R$${value}`;

const groups = [
  { key: "2026-11", label: "Nov", values: [100, 40] },
  { key: "2026-12", label: "Dec", values: [90, 10] },
];

function renderColumns(series: { key: string; label: string }[]): string {
  return renderToStaticMarkup(
    <ColumnChart
      series={series}
      groups={groups}
      width={400}
      formatValue={format}
      label="Cash flow"
    />,
  );
}

describe("ColumnChart", () => {
  test("gives each group an accessible name with every series' value", () => {
    const html = renderColumns([
      { key: "income", label: "Income" },
      { key: "expenses", label: "Expenses" },
    ]);

    expect(html).toContain('aria-label="Nov: Income R$100, Expenses R$40"');
    expect(html).toContain('aria-label="Dec: Income R$90, Expenses R$10"');
  });

  test("shows a legend for two series and none for one", () => {
    expect(
      renderColumns([
        { key: "a", label: "A" },
        { key: "b", label: "B" },
      ]),
    ).toContain("data-chart-legend");
    expect(renderColumns([{ key: "a", label: "A" }])).not.toContain("data-chart-legend");
  });

  test("paints marks with presentation attributes a stylesheet can override", () => {
    const html = renderColumns([{ key: "income", label: "Income" }]);

    expect(html).toMatch(/<path d="M[^"]+" data-series="income" fill="currentColor"/);
    expect(html).not.toContain('style="fill');
  });
});

describe("BarChart", () => {
  test("prints each item's value and names it with its detail", () => {
    const html = renderToStaticMarkup(
      <BarChart
        items={[{ key: "rent", label: "Rent", value: 2500, detail: "1 transaction" }]}
        width={400}
        formatValue={format}
        label="Expenses by category"
      />,
    );

    expect(html).toContain(">R$2500</text>");
    expect(html).toContain('aria-label="Rent: R$2500, 1 transaction"');
  });
});

describe("ChartContainer", () => {
  test("renders the title, the chart at the initial width and the table view", () => {
    const html = renderToStaticMarkup(
      <ChartContainer title="Cash flow" table={<table />} initialWidth={500}>
        {(width) => <span>width {width}</span>}
      </ChartContainer>,
    );

    expect(html).toContain(
      '<figcaption data-chart-title="true"><span data-chart-title-text="true">Cash flow</span></figcaption>',
    );
    expect(html).toContain("<span>width 500</span>");
    expect(html).toMatch(
      /<summary[^>]*><span[^>]*>Show as table<\/span><\/summary><table><\/table>/,
    );
  });
});

describe("LineChart", () => {
  const xs = [
    { key: "2026-11", label: "Nov" },
    { key: "2026-12", label: "Dec" },
  ];

  test("names each month with every line's value there, and says when there is none", () => {
    const html = renderToStaticMarkup(
      <LineChart
        xs={[{ key: "2026-10", label: "Oct" }, ...xs]}
        series={[
          {
            key: "checking",
            label: "Checking",
            points: [
              { x: "2026-11", value: 500 },
              { x: "2026-12", value: 450 },
            ],
          },
          { key: "card", label: "Card", points: [{ x: "2026-12", value: -80 }] },
        ]}
        width={400}
        formatValue={format}
        label="Balances"
      />,
    );

    expect(html).toContain('aria-label="Oct: no data"');
    expect(html).toContain('aria-label="Nov: Checking R$500"');
    expect(html).toContain('aria-label="Dec: Checking R$450, Card R$-80"');
    expect(html).toContain("data-chart-legend");
  });

  test("shows no legend for one line", () => {
    const html = renderToStaticMarkup(
      <LineChart
        xs={xs}
        series={[{ key: "net", label: "Net position", points: [{ x: "2026-11", value: 1 }] }]}
        width={400}
        formatValue={format}
        label="Net position"
      />,
    );

    expect(html).not.toContain("data-chart-legend");
  });
});
