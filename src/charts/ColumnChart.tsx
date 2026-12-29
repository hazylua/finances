import { useMemo, useState } from "react";

import { t } from "../shared/i18n";
import { BandAxis, ValueAxis } from "./Axis";
import { ChartTooltip, tooltipAlign } from "./ChartTooltip";
import { columnLayout, DIVERGING_THICKNESS, type ColumnGroup, type Margin } from "./layout";
import { Legend } from "./Legend";
import { seriesPaint } from "./series";

export type ColumnChartProps = {
  series: readonly { key: string; label: string }[];
  groups: readonly ColumnGroup[];
  width: number;
  height?: number;
  margin?: Partial<Margin>;
  formatValue: (value: number) => string;
  formatTick?: (value: number) => string;
  label: string;
  arrangement?: "grouped" | "diverging";
  historyStart?: { key: string; label: string } | undefined;
  tickCount?: number;
  legend?: boolean;
  className?: string;
};

const DEFAULT_MARGIN: Margin = { top: 16, right: 8, bottom: 32, left: 96 };

export function ColumnChart({
  series,
  groups,
  width,
  height = 280,
  margin,
  formatValue,
  formatTick = formatValue,
  label,
  arrangement = "grouped",
  historyStart,
  tickCount = 5,
  legend = true,
  className,
}: ColumnChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const layout = useMemo(
    () =>
      columnLayout(
        groups,
        { width, height },
        { ...DEFAULT_MARGIN, ...margin },
        tickCount,
        arrangement,
      ),
    [groups, width, height, margin, tickCount, arrangement],
  );
  const history =
    historyStart === undefined || historyStart.key === layout.groups[0]?.key
      ? undefined
      : layout.groups.find((group) => group.key === historyStart.key);
  const activeGroup = active === null ? undefined : layout.groups[active];
  const activeBars = layout.bars.filter((bar) => bar.groupIndex === active);

  return (
    <div data-chart-kind="columns" className={className}>
      {legend && series.length > 1 ? <Legend series={series} /> : null}
      <div style={{ position: "relative" }}>
        <svg
          width="100%"
          viewBox={`0 0 ${width} ${height}`}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SVG has no grouping element with a role
          role="group"
          aria-label={label}
          onPointerLeave={() => setActive(null)}
        >
          <ValueAxis ticks={layout.ticks} plot={layout.plot} format={formatTick} />
          <BandAxis groups={layout.groups} y={layout.plot.y + layout.plot.height + 8} />
          {history === undefined || historyStart === undefined ? null : (
            <g data-chart-history>
              <line
                x1={history.hitArea.x}
                x2={history.hitArea.x}
                y1={layout.plot.y}
                y2={layout.plot.y + layout.plot.height}
                strokeWidth={1}
                strokeDasharray="3 3"
                shapeRendering="crispEdges"
              />
              <text
                x={history.hitArea.x - 8}
                y={layout.plot.y}
                textAnchor="end"
                dominantBaseline="hanging"
              >
                {historyStart.label}
              </text>
            </g>
          )}
          {layout.groups.map((group, groupIndex) => {
            const values = groups[groupIndex]?.values ?? [];
            return (
              <g
                key={group.key}
                data-group={group.key}
                data-active={active === groupIndex || undefined}
              >
                {layout.bars
                  .filter((bar) => bar.groupIndex === groupIndex)
                  .map((bar) => (
                    <path
                      key={bar.seriesIndex}
                      d={bar.path}
                      data-series={series[bar.seriesIndex]?.key}
                      data-negative={bar.value < 0 || undefined}
                      {...seriesPaint(bar.seriesIndex)}
                    />
                  ))}
                {group.netY === undefined || values.every((item) => item === 0) ? null : (
                  <rect
                    x={group.center - DIVERGING_THICKNESS / 2 - 4}
                    y={group.netY - 1}
                    width={DIVERGING_THICKNESS + 8}
                    height={2}
                    rx={1}
                    data-chart-net
                  />
                )}
                <rect
                  {...group.hitArea}
                  fill="transparent"
                  tabIndex={0}
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an SVG mark cannot be an <img>
                  role="img"
                  aria-label={`${group.label}: ${series
                    .map((item, index) => `${item.label} ${formatValue(values[index] ?? 0)}`)
                    .join(", ")}`}
                  data-chart-hit
                  onPointerEnter={() => setActive(groupIndex)}
                  onFocus={() => setActive(groupIndex)}
                  onBlur={() => setActive(null)}
                />
              </g>
            );
          })}
        </svg>
        {activeGroup ? (
          <ChartTooltip
            x={activeGroup.center}
            y={Math.min(layout.baseline, ...activeBars.map((bar) => bar.y)) - 8}
            align={tooltipAlign(
              activeGroup.center,
              layout.plot.x,
              layout.plot.x + layout.plot.width,
            )}
            title={activeGroup.label}
            rows={[
              ...series.map((item, index) => ({
                key: item.key,
                label: item.label,
                value: formatValue(groups[active ?? 0]?.values[index] ?? 0),
                series: { key: item.key, index },
              })),
              ...(groups[active ?? 0]?.net === undefined
                ? []
                : [
                    {
                      key: "net",
                      label: t("reports.net"),
                      value: formatValue(groups[active ?? 0]?.net ?? 0),
                    },
                  ]),
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}
