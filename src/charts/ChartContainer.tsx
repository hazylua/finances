import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { t } from "../shared/i18n";

export type ChartContainerProps = {
  title: ReactNode;
  description?: ReactNode;
  table: ReactNode;
  children: (width: number) => ReactNode;
  initialWidth?: number;
  busy?: boolean;
  titleHidden?: boolean;
  flow?: "in" | "out" | "balance" | undefined;
  tableToggle?: "below" | "head";
  className?: string;
  style?: CSSProperties;
};

export function ChartContainer({
  title,
  description,
  table,
  children,
  initialWidth = 640,
  busy = false,
  titleHidden = false,
  flow,
  tableToggle = "below",
  className,
  style,
}: ChartContainerProps) {
  const plot = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initialWidth);

  useLayoutEffect(() => {
    const element = plot.current;
    if (!element) {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.floor(entry?.contentRect.width ?? 0);
      if (measured > 0) {
        setWidth(measured);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <figure
      className={className}
      style={style}
      data-chart
      data-flow={flow}
      aria-busy={busy || undefined}
    >
      <figcaption data-chart-title className={titleHidden ? "visually-hidden" : undefined}>
        <span data-chart-title-text>{title}</span>
        {description === undefined ? null : <span data-chart-description>{description}</span>}
      </figcaption>
      <div ref={plot} data-chart-plot>
        {children(width)}
      </div>
      {tableToggle === "head" ? (
        <div data-chart-table-twin>{table}</div>
      ) : (
        <details data-chart-table>
          <summary data-scope="button" data-part="container" data-variant="link">
            <span data-scope="button" data-part="label">
              {t("charts.showTable")}
            </span>
          </summary>
          {table}
        </details>
      )}
    </figure>
  );
}

export function ChartTableToggle({ glyph }: { glyph: ReactNode }) {
  return (
    <label
      data-scope="button"
      data-part="container"
      data-variant="icon"
      data-size="sm"
      data-held="section.action"
      title={t("charts.showTable")}
    >
      <input
        type="checkbox"
        className="visually-hidden"
        data-chart-table-toggle
        aria-label={t("charts.showTable")}
      />
      {glyph}
    </label>
  );
}
