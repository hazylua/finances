import type { CSSProperties, ReactNode } from "react";

import { SeriesSwatch, type SwatchShape } from "./series";

export type ChartTooltipRow = {
  key: string;
  label: ReactNode;
  value: ReactNode;
  series?: { key: string; index: number; shape?: SwatchShape };
};

export type TooltipAlign = "start" | "center" | "end";

const TRANSLATE_X: Record<TooltipAlign, string> = { start: "0", center: "-50%", end: "-100%" };

export function tooltipAlign(x: number, left: number, right: number): TooltipAlign {
  const share = right > left ? (x - left) / (right - left) : 0.5;
  if (share < 0.25) return "start";
  if (share > 0.75) return "end";
  return "center";
}

export type ChartTooltipProps = {
  x: number;
  y: number;
  align?: TooltipAlign;
  title?: ReactNode;
  rows: readonly ChartTooltipRow[];
  className?: string;
  style?: CSSProperties;
};

export function ChartTooltip({
  x,
  y,
  align = "center",
  title,
  rows,
  className,
  style,
}: ChartTooltipProps) {
  return (
    <div
      aria-hidden="true"
      data-chart-tooltip
      className={className}
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(${TRANSLATE_X[align]}, -100%)`,
        whiteSpace: "nowrap",
        pointerEvents: "none",
        ...style,
      }}
    >
      {title === undefined ? null : <div data-chart-tooltip-title>{title}</div>}
      <ul>
        {rows.map((row) => (
          <li key={row.key} data-series={row.series?.key}>
            <strong>{row.value}</strong>{" "}
            {row.series ? (
              <SeriesSwatch
                series={row.series.key}
                index={row.series.index}
                shape={row.series.shape ?? "square"}
              />
            ) : null}{" "}
            {row.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
