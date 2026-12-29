export function seriesPaint(index: number): {
  fill: string;
  fillOpacity?: number;
  "data-series-index": number;
} {
  return index === 0
    ? { fill: "currentColor", "data-series-index": index }
    : {
        fill: "currentColor",
        fillOpacity: Math.max(0.2, 1 - 0.55 * index),
        "data-series-index": index,
      };
}

const DASHES = [undefined, "6 3", "2 3", "8 3 2 3", "1 2"];

export function seriesStroke(index: number): {
  stroke: string;
  strokeOpacity?: number;
  strokeDasharray?: string;
  "data-series-index": number;
} {
  const dash = DASHES[index % DASHES.length];
  return {
    stroke: "currentColor",
    "data-series-index": index,
    ...(index === 0 ? {} : { strokeOpacity: Math.max(0.35, 1 - 0.2 * index) }),
    ...(dash === undefined ? {} : { strokeDasharray: dash }),
  };
}

export type SwatchShape = "square" | "line";

export function SeriesSwatch({
  series,
  index,
  shape = "square",
}: {
  series: string;
  index: number;
  shape?: SwatchShape;
}) {
  if (shape === "line") {
    return (
      <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true" data-chart-swatch>
        <line
          x1={0}
          x2={20}
          y1={6}
          y2={6}
          strokeWidth={2}
          data-series={series}
          {...seriesStroke(index)}
        />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" data-chart-swatch>
      <rect width="12" height="12" rx="2" data-series={series} {...seriesPaint(index)} />
    </svg>
  );
}
