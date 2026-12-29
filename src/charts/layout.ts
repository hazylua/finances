import { scaleBand, scaleLinear, scalePoint } from "d3-scale";

export type Rect = { x: number; y: number; width: number; height: number };

export type Margin = { top: number; right: number; bottom: number; left: number };

export const MAX_BAR_THICKNESS = 24;

export const DIVERGING_THICKNESS = 20;

export const BAR_GAP = 2;

export const BAR_RADIUS = 4;

export type BarEnd = "top" | "bottom" | "left" | "right";

export function barPath(rect: Rect, end: BarEnd, radius = BAR_RADIUS): string {
  const { x, y, width, height } = rect;
  if (width <= 0 || height <= 0) {
    return "";
  }
  const vertical = end === "top" || end === "bottom";
  const r = round(Math.min(radius, vertical ? width / 2 : height / 2, vertical ? height : width));
  const left = round(x);
  const top = round(y);
  const right = round(x + width);
  const bottom = round(y + height);
  const arc = (toX: number, toY: number) => `A${r},${r} 0 0 1 ${round(toX)},${round(toY)}`;

  switch (end) {
    case "top":
      return `M${left},${bottom}V${round(top + r)}${arc(left + r, top)}H${round(right - r)}${arc(right, top + r)}V${bottom}Z`;
    case "bottom":
      return `M${left},${top}H${right}V${round(bottom - r)}${arc(right - r, bottom)}H${round(left + r)}${arc(left, bottom - r)}Z`;
    case "right":
      return `M${left},${top}H${round(right - r)}${arc(right, top + r)}V${round(bottom - r)}${arc(right - r, bottom)}H${left}Z`;
    case "left":
      return `M${right},${top}V${bottom}H${round(left + r)}${arc(left, bottom - r)}V${round(top + r)}${arc(left + r, top)}Z`;
  }
}

export type ColumnGroup = {
  key: string;
  label: string;
  values: readonly number[];
  net?: number | undefined;
};

export type ColumnBar = Rect & {
  groupIndex: number;
  seriesIndex: number;
  value: number;
  path: string;
};

export type ColumnLayout = {
  plot: Rect;
  baseline: number;
  ticks: { value: number; y: number }[];
  groups: { key: string; label: string; center: number; hitArea: Rect; netY?: number }[];
  bars: ColumnBar[];
};

export function columnLayout(
  groups: readonly ColumnGroup[],
  size: { width: number; height: number },
  margin: Margin,
  tickCount = 5,
  arrangement: "grouped" | "diverging" = "grouped",
): ColumnLayout {
  const plot: Rect = {
    x: margin.left,
    y: margin.top,
    width: Math.max(0, size.width - margin.left - margin.right),
    height: Math.max(0, size.height - margin.top - margin.bottom),
  };
  const band = scaleBand()
    .domain(groups.map((group) => group.key))
    .range([plot.x, plot.x + plot.width])
    .paddingInner(0.2)
    .paddingOuter(0.1);
  const value = scaleLinear()
    .domain(valueDomain(groups.flatMap((group) => group.values)))
    .nice(tickCount)
    .range([plot.y + plot.height, plot.y]);
  const baseline = value(0);

  const diverging = arrangement === "diverging";
  const seriesCount = diverging ? 1 : Math.max(1, ...groups.map((group) => group.values.length));
  const thickness = Math.max(
    1,
    Math.min(
      diverging ? DIVERGING_THICKNESS : MAX_BAR_THICKNESS,
      (band.bandwidth() - BAR_GAP * (seriesCount - 1)) / seriesCount,
    ),
  );
  const clusterWidth = thickness * seriesCount + BAR_GAP * (seriesCount - 1);
  const outerGap = (band.step() - band.bandwidth()) / 2;

  return {
    plot,
    baseline: round(baseline),
    ticks: value.ticks(tickCount).map((tick) => ({ value: tick, y: round(value(tick)) })),
    groups: groups.map((group) => {
      const start = band(group.key) ?? plot.x;
      return {
        key: group.key,
        label: group.label,
        center: round(start + band.bandwidth() / 2),
        ...(group.net === undefined ? {} : { netY: round(value(group.net)) }),
        hitArea: rounded({
          x: start - outerGap,
          y: plot.y,
          width: band.step(),
          height: plot.height,
        }),
      };
    }),
    bars: groups.flatMap((group, groupIndex) => {
      const start = (band(group.key) ?? plot.x) + (band.bandwidth() - clusterWidth) / 2;
      return group.values.map((amount, seriesIndex) => {
        const end = value(amount);
        const rect = rounded({
          x: diverging ? start : start + seriesIndex * (thickness + BAR_GAP),
          y: Math.min(end, baseline),
          width: thickness,
          height: Math.abs(baseline - end),
        });
        return {
          ...rect,
          groupIndex,
          seriesIndex,
          value: amount,
          path: barPath(rect, amount < 0 ? "bottom" : "top"),
        };
      });
    }),
  };
}

export type BarItem = {
  key: string;
  label: string;
  value: number;
  previous?: number | undefined;
};

export type BarValueLabel = { x: number; y: number; anchor: "start" | "end" };

export type BarRow = BarItem & {
  labelY: number;
  bar: Rect;
  path: string;
  valueLabel: BarValueLabel;
  comparison?: { bar: Rect; path: string; valueLabel: BarValueLabel };
  hitArea: Rect;
};

export type BarListLayout = { height: number; baseline: number; rows: BarRow[] };

export type BarListOptions = {
  labelHeight: number;
  thickness: number;
  rowGap: number;
  valueSpace: number;
};

const DEFAULT_BAR_LIST: BarListOptions = {
  labelHeight: 20,
  thickness: 16,
  rowGap: 12,
  valueSpace: 104,
};

export function barListLayout(
  items: readonly BarItem[],
  width: number,
  options: Partial<BarListOptions> = {},
): BarListLayout {
  const { labelHeight, thickness, rowGap, valueSpace } = { ...DEFAULT_BAR_LIST, ...options };
  const comparing = items.some((item) => item.previous !== undefined);
  const values = items.flatMap((item) =>
    item.previous === undefined ? [item.value] : [item.value, item.previous],
  );
  const hasNegative = values.some((amount) => amount < 0);
  const value = scaleLinear()
    .domain(valueDomain(values))
    .range([hasNegative ? valueSpace : 0, Math.max(0, width - valueSpace)]);
  const baseline = value(0);
  const barsHeight = comparing ? thickness * 2 + BAR_GAP : thickness;
  const rowHeight = labelHeight + barsHeight + rowGap;

  const place = (amount: number, y: number) => {
    const end = value(amount);
    const bar = rounded({
      x: Math.min(end, baseline),
      y,
      width: Math.abs(end - baseline),
      height: thickness,
    });
    const negative = amount < 0;
    return {
      bar,
      path: barPath(bar, negative ? "left" : "right"),
      valueLabel: {
        x: round(negative ? end - 6 : end + 6),
        y: round(y + thickness / 2),
        anchor: negative ? ("end" as const) : ("start" as const),
      },
    };
  };

  return {
    height: items.length * rowHeight,
    baseline: round(baseline),
    rows: items.map((item, index) => {
      const top = index * rowHeight;
      const barTop = top + labelHeight;
      return {
        ...item,
        labelY: round(top + labelHeight - 6),
        ...place(item.value, barTop),
        ...(comparing
          ? { comparison: place(item.previous ?? 0, barTop + thickness + BAR_GAP) }
          : {}),
        hitArea: rounded({ x: 0, y: top, width, height: rowHeight }),
      };
    }),
  };
}

export type LinePoint = { x: string; value: number };

export type LineLayout = {
  plot: Rect;
  ticks: { value: number; y: number }[];
  xs: { key: string; label: string; x: number; hitArea: Rect }[];
  series: {
    key: string;
    path: string;
    points: { x: string; cx: number; cy: number; value: number }[];
  }[];
};

export function lineLayout(
  xs: readonly { key: string; label: string }[],
  series: readonly { key: string; points: readonly LinePoint[] }[],
  size: { width: number; height: number },
  margin: Margin,
  tickCount = 5,
  curve: "linear" | "step" = "linear",
): LineLayout {
  const plot: Rect = {
    x: margin.left,
    y: margin.top,
    width: Math.max(0, size.width - margin.left - margin.right),
    height: Math.max(0, size.height - margin.top - margin.bottom),
  };
  const position = scalePoint()
    .domain(xs.map((item) => item.key))
    .range([plot.x, plot.x + plot.width])
    .padding(0.5);
  const values = series.flatMap((item) => item.points.map((point) => point.value));
  const high = Math.max(...values);
  const lowest = Math.min(...values);
  const low = lowest < 0 && high > 0 && -lowest < 0.01 * (high - lowest) ? 0 : lowest;
  const domain: [number, number] =
    values.length === 0 ? [0, 1] : low === high ? [low - 1, high + 1] : [low, high];
  const value = scaleLinear()
    .domain(domain)
    .nice(tickCount)
    .range([plot.y + plot.height, plot.y])
    .clamp(true);
  const order = new Map(xs.map((item, index) => [item.key, index]));
  const step = position.step();

  return {
    plot,
    ticks: value.ticks(tickCount).map((tick) => ({ value: tick, y: round(value(tick)) })),
    xs: xs.map((item) => {
      const x = position(item.key) ?? plot.x;
      return {
        key: item.key,
        label: item.label,
        x: round(x),
        hitArea: rounded({ x: x - step / 2, y: plot.y, width: step, height: plot.height }),
      };
    }),
    series: series.map((item) => {
      const points = item.points
        .filter((point) => order.has(point.x))
        .toSorted((a, b) => (order.get(a.x) ?? 0) - (order.get(b.x) ?? 0))
        .map((point) => ({
          x: point.x,
          cx: round(position(point.x) ?? plot.x),
          cy: round(value(point.value)),
          value: point.value,
        }));
      const path = points
        .map((point, index) => {
          const previous = points[index - 1];
          const joined =
            previous !== undefined &&
            (order.get(point.x) ?? 0) - (order.get(previous.x) ?? 0) === 1;
          if (!joined) return `M${point.cx},${point.cy}`;
          return curve === "step" ? `H${point.cx}V${point.cy}` : `L${point.cx},${point.cy}`;
        })
        .join("");
      return { key: item.key, path, points };
    }),
  };
}

function valueDomain(values: readonly number[]): [number, number] {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  return low === high ? [0, 1] : [low, high];
}

function rounded(rect: Rect): Rect {
  return {
    x: round(rect.x),
    y: round(rect.y),
    width: round(rect.width),
    height: round(rect.height),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
