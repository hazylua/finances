import { SeriesSwatch, type SwatchShape } from "./series";

export type LegendProps = {
  series: readonly { key: string; label: string }[];
  shape?: SwatchShape;
  marker?: string | undefined;
  tick?: string | undefined;
  className?: string;
};

export function Legend({
  series,
  shape = "square",
  marker,
  tick,
  className,
  held,
}: LegendProps & { held?: string }) {
  return (
    <ul data-chart-legend data-held={held} className={className}>
      {series.map((item, index) => (
        <li key={item.key} data-series={item.key}>
          <SeriesSwatch series={item.key} index={index} shape={shape} /> {item.label}
        </li>
      ))}
      {tick === undefined ? null : (
        <li data-chart-legend-tick>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" data-chart-swatch>
            <rect x={0} y={5} width={12} height={2} rx={1} />
          </svg>{" "}
          {tick}
        </li>
      )}
      {marker === undefined ? null : (
        <li data-chart-legend-marker>
          <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true" data-chart-swatch>
            <line x1={0} x2={20} y1={6} y2={6} strokeWidth={1} strokeDasharray="2 3" />
          </svg>{" "}
          {marker}
        </li>
      )}
    </ul>
  );
}
