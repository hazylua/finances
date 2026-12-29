import { useMemo, useState } from "react";

import { t } from "../shared/i18n";
import { ValueAxis } from "./Axis";
import { ChartTooltip, tooltipAlign } from "./ChartTooltip";
import { lineLayout, type LinePoint, type Margin } from "./layout";
import { Legend } from "./Legend";
import { seriesStroke } from "./series";

export type LineChartSeries = { key: string; label: string; points: readonly LinePoint[] };

export type LineChartProps = {
  xs: readonly { key: string; label: string }[];
  series: readonly LineChartSeries[];
  width: number;
  height?: number;
  margin?: Partial<Margin>;
  formatValue: (value: number) => string;
  formatTick?: (value: number) => string;
  label: string;
  curve?: "linear" | "step";
  historyStart?: string | undefined;
  xTicks?: readonly string[] | undefined;
  area?: boolean;
  endLabel?: ((value: number) => string) | undefined;
  endLabelAt?: "right" | "above";
  tickCount?: number;
  marker?: { x: string; label: string } | undefined;
  className?: string;
};

const DEFAULT_MARGIN: Margin = { top: 16, right: 16, bottom: 32, left: 72 };
const END_LABEL_ROOM = 72;

const LABEL_WIDTH = 104;
const LABEL_HALF_WIDTH = LABEL_WIDTH / 2;

export function LineChart({
  xs,
  series,
  width,
  height = 240,
  margin,
  formatValue,
  formatTick = formatValue,
  label,
  curve = "linear",
  historyStart,
  xTicks,
  area = false,
  endLabel,
  endLabelAt = "right",
  tickCount = 5,
  marker,
  className,
}: LineChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const layout = useMemo(
    () =>
      lineLayout(
        xs,
        series,
        { width, height },
        {
          ...DEFAULT_MARGIN,
          ...(endLabel === undefined || endLabelAt === "above" ? {} : { right: END_LABEL_ROOM }),
          ...margin,
        },
        tickCount,
        curve,
      ),
    [xs, series, width, height, margin, curve, endLabel, endLabelAt, tickCount],
  );
  const history =
    historyStart === layout.xs[0]?.key
      ? undefined
      : layout.xs.find((item) => item.key === historyStart);
  const markerX =
    marker === undefined ? undefined : layout.xs.find((item) => item.key === marker.x);
  const first = layout.series[0];
  const last = first?.points.at(-1);
  const baseline =
    layout.ticks.find((tick) => tick.value === 0)?.y ?? layout.plot.y + layout.plot.height;
  const shaded =
    area &&
    series.length === 1 &&
    first !== undefined &&
    first.points.length > 1 &&
    !first.path.slice(1).includes("M")
      ? `${first.path}V${baseline}H${first.points[0]?.cx ?? layout.plot.x}Z`
      : undefined;
  const tickKeys = xTicks === undefined ? undefined : new Set(xTicks);
  const labelEvery = Math.max(1, Math.ceil((xs.length * LABEL_WIDTH) / layout.plot.width));
  const activeX = active === null ? undefined : layout.xs[active];
  const valuesAt = (key: string) =>
    series.flatMap((item, index) => {
      const point = item.points.find((candidate) => candidate.x === key);
      return point === undefined ? [] : [{ item, index, value: point.value }];
    });

  return (
    <div data-chart-kind="lines" className={className}>
      {series.length > 1 ? <Legend series={series} shape="line" marker={marker?.label} /> : null}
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
          <g aria-hidden="true" data-chart-axis="x">
            {layout.xs.map((item, index) => {
              if (tickKeys !== undefined) {
                if (!tickKeys.has(item.key)) return null;
                const anchor =
                  item.key === xTicks?.[0]
                    ? "start"
                    : item.key === xTicks?.at(-1)
                      ? "end"
                      : "middle";
                return (
                  <text
                    key={item.key}
                    x={item.x}
                    y={layout.plot.y + layout.plot.height + 8}
                    textAnchor={anchor}
                    dominantBaseline="hanging"
                    fill="currentColor"
                  >
                    {item.label}
                  </text>
                );
              }
              if ((layout.xs.length - 1 - index) % labelEvery !== 0) {
                return null;
              }
              const atEdge = index === layout.xs.length - 1 && item.x + LABEL_HALF_WIDTH > width;
              return (
                <text
                  key={item.key}
                  x={atEdge ? width : item.x}
                  y={layout.plot.y + layout.plot.height + 8}
                  textAnchor={atEdge ? "end" : "middle"}
                  dominantBaseline="hanging"
                  fill="currentColor"
                >
                  {item.label}
                </text>
              );
            })}
          </g>
          {history === undefined ? null : (
            <g data-chart-history>
              <line
                x1={history.x}
                x2={history.x}
                y1={layout.plot.y}
                y2={layout.plot.y + layout.plot.height}
                strokeWidth={1}
                strokeDasharray="4 4"
                shapeRendering="crispEdges"
              />
              <text x={history.x + 6} y={layout.plot.y} dominantBaseline="hanging">
                {t("charts.historyStarts")}
              </text>
            </g>
          )}
          {shaded === undefined ? null : (
            <path
              d={shaded}
              data-chart-area
              data-series-index={0}
              fill="currentColor"
              fillOpacity={0.07}
            />
          )}
          {markerX === undefined || marker === undefined ? null : (
            <g data-chart-marker-line>
              <line
                x1={markerX.x}
                x2={markerX.x}
                y1={layout.plot.y}
                y2={layout.plot.y + layout.plot.height}
                strokeWidth={1}
                strokeDasharray="2 3"
                shapeRendering="crispEdges"
              />
            </g>
          )}
          {layout.series.map((item, index) => (
            <path
              key={item.key}
              d={item.path}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              data-series={item.key}
              {...seriesStroke(index)}
            />
          ))}
          {endLabel === undefined || last === undefined ? null : (
            <g aria-hidden="true" data-chart-end-label>
              <circle
                cx={last.cx}
                cy={last.cy}
                r={3.5}
                fill="currentColor"
                stroke="Canvas"
                strokeWidth={2}
                data-series-index={0}
                data-chart-end-dot
              />
              {endLabelAt === "above" ? (
                <text x={last.cx - 8} y={last.cy - 10} textAnchor="end">
                  {endLabel(last.value)}
                </text>
              ) : (
                <text x={last.cx + 8} y={last.cy} dominantBaseline="middle">
                  {endLabel(last.value)}
                </text>
              )}
            </g>
          )}
          {activeX ? (
            <g aria-hidden="true" data-chart-crosshair>
              <line
                x1={activeX.x}
                x2={activeX.x}
                y1={layout.plot.y}
                y2={layout.plot.y + layout.plot.height}
                stroke="currentColor"
                strokeOpacity={0.4}
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              {layout.series.map((item, index) => {
                const point = item.points.find((candidate) => candidate.x === activeX.key);
                return point === undefined ? null : (
                  <circle
                    key={item.key}
                    cx={point.cx}
                    cy={point.cy}
                    r={4}
                    fill="currentColor"
                    fillOpacity={seriesStroke(index).strokeOpacity ?? 1}
                    stroke="Canvas"
                    strokeWidth={2}
                    data-series={item.key}
                    data-series-index={index}
                    data-chart-marker
                  />
                );
              })}
            </g>
          ) : null}
          {layout.xs.map((item, index) => (
            <rect
              key={item.key}
              {...item.hitArea}
              fill="transparent"
              tabIndex={0}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an SVG mark cannot be an <img>
              role="img"
              aria-label={`${item.label}: ${
                valuesAt(item.key)
                  .map(({ item: line, value }) => `${line.label} ${formatValue(value)}`)
                  .join(", ") || t("charts.noData")
              }`}
              data-chart-hit
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            />
          ))}
        </svg>
        {activeX && valuesAt(activeX.key).length > 0 ? (
          <ChartTooltip
            x={activeX.x}
            y={layout.plot.y}
            align={tooltipAlign(activeX.x, layout.plot.x, layout.plot.x + layout.plot.width)}
            title={activeX.label}
            rows={valuesAt(activeX.key).map(({ item, index, value }) => ({
              key: item.key,
              label: item.label,
              value: formatValue(value),
              series: { key: item.key, index, shape: "line" },
            }))}
          />
        ) : null}
      </div>
    </div>
  );
}
