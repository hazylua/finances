import { useMemo, useState } from "react";

import { t } from "../shared/i18n";
import { ChartTooltip } from "./ChartTooltip";
import { barListLayout, type BarItem, type BarListOptions } from "./layout";
import { Legend } from "./Legend";
import { seriesPaint } from "./series";

export type BarChartItem = BarItem & {
  detail?: string;
};

export type BarChartProps = {
  items: readonly BarChartItem[];
  periods?: { current: string; previous: string } | undefined;
  width: number;
  formatValue: (value: number) => string;
  label: string;
  options?: Partial<BarListOptions>;
  className?: string;
};

export function BarChart({
  items,
  periods,
  width,
  formatValue,
  label,
  options,
  className,
}: BarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const layout = useMemo(() => barListLayout(items, width, options), [items, width, options]);
  const activeRow = active === null ? undefined : layout.rows[active];
  const activeItem = active === null ? undefined : items[active];
  const comparing = layout.rows.some((row) => row.comparison !== undefined);
  const series = [
    { key: "current", label: periods?.current ?? t("charts.current") },
    { key: "previous", label: periods?.previous ?? t("charts.previous") },
  ];

  return (
    <div data-chart-kind="bars" className={className} style={{ position: "relative" }}>
      {comparing ? <Legend series={series} /> : null}
      <svg
        width="100%"
        viewBox={`0 0 ${width} ${layout.height}`}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SVG has no grouping element with a role
        role="group"
        aria-label={label}
        onPointerLeave={() => setActive(null)}
      >
        {layout.rows.map((row, index) => {
          const detail = items[index]?.detail;
          const value = formatValue(row.value);
          const previous =
            row.comparison === undefined ? undefined : formatValue(row.previous ?? 0);
          const barsBottom = (row.comparison?.bar ?? row.bar).y + row.bar.height;
          return (
            <g key={row.key} data-row={row.key} data-active={active === index || undefined}>
              <text x={0} y={row.labelY} fill="currentColor" aria-hidden="true">
                {row.label}
              </text>
              <line
                x1={layout.baseline}
                x2={layout.baseline}
                y1={row.bar.y - 2}
                y2={barsBottom + 2}
                stroke="currentColor"
                strokeOpacity={0.6}
                strokeWidth={1}
                shapeRendering="crispEdges"
                aria-hidden="true"
                data-chart-axis="zero"
              />
              <path
                d={row.path}
                data-series={comparing ? "current" : undefined}
                data-negative={row.value < 0 || undefined}
                {...seriesPaint(0)}
              />
              <text
                x={row.valueLabel.x}
                y={row.valueLabel.y}
                textAnchor={row.valueLabel.anchor}
                dominantBaseline="middle"
                fill="currentColor"
                aria-hidden="true"
              >
                {value}
              </text>
              {row.comparison === undefined ? null : (
                <>
                  <path
                    d={row.comparison.path}
                    data-series="previous"
                    data-negative={(row.previous ?? 0) < 0 || undefined}
                    {...seriesPaint(1)}
                  />
                  <text
                    x={row.comparison.valueLabel.x}
                    y={row.comparison.valueLabel.y}
                    textAnchor={row.comparison.valueLabel.anchor}
                    dominantBaseline="middle"
                    fill="currentColor"
                    fillOpacity={0.7}
                    aria-hidden="true"
                  >
                    {previous}
                  </text>
                </>
              )}
              <rect
                {...row.hitArea}
                fill="transparent"
                tabIndex={0}
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an SVG mark cannot be an <img>
                role="img"
                aria-label={`${row.label}: ${value}${
                  previous === undefined ? "" : `, ${series[1]?.label}: ${previous}`
                }${detail === undefined ? "" : `, ${detail}`}`}
                data-chart-hit
                onPointerEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              />
            </g>
          );
        })}
      </svg>
      {activeRow && (comparing || activeItem?.detail !== undefined) ? (
        <ChartTooltip
          x={activeRow.bar.x}
          y={activeRow.bar.y - 4}
          align="start"
          title={activeRow.label}
          rows={
            comparing
              ? [
                  {
                    key: "current",
                    label: series[0]?.label,
                    value: formatValue(activeRow.value),
                    series: { key: "current", index: 0 },
                  },
                  {
                    key: "previous",
                    label: series[1]?.label,
                    value: formatValue(activeRow.previous ?? 0),
                    series: { key: "previous", index: 1 },
                  },
                  ...(activeItem?.detail === undefined
                    ? []
                    : [{ key: "detail", label: activeItem.detail, value: "" }]),
                ]
              : [
                  {
                    key: "value",
                    label: activeItem?.detail,
                    value: formatValue(activeRow.value),
                  },
                ]
          }
        />
      ) : null}
    </div>
  );
}
