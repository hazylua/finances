import type { Rect } from "./layout";

export type ValueAxisProps = {
  ticks: readonly { value: number; y: number }[];
  plot: Rect;
  format: (value: number) => string;
};

export function ValueAxis({ ticks, plot, format }: ValueAxisProps) {
  return (
    <g aria-hidden="true" data-chart-axis="value">
      {ticks.map((tick) => (
        <g key={tick.value} data-zero={tick.value === 0 || undefined}>
          <line
            x1={plot.x}
            x2={plot.x + plot.width}
            y1={tick.y}
            y2={tick.y}
            stroke="currentColor"
            strokeOpacity={tick.value === 0 ? 0.6 : 0.15}
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
          <text
            x={plot.x - 8}
            y={tick.y}
            textAnchor="end"
            dominantBaseline="middle"
            fill="currentColor"
          >
            {format(tick.value)}
          </text>
        </g>
      ))}
    </g>
  );
}

export type BandAxisProps = {
  groups: readonly { key: string; label: string; center: number }[];
  y: number;
};

export function BandAxis({ groups, y }: BandAxisProps) {
  return (
    <g aria-hidden="true" data-chart-axis="band">
      {groups.map((group) => (
        <text
          key={group.key}
          x={group.center}
          y={y}
          textAnchor="middle"
          dominantBaseline="hanging"
          fill="currentColor"
        >
          {group.label}
        </text>
      ))}
    </g>
  );
}
