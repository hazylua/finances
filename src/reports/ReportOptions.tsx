import { useId, type CSSProperties } from "react";

import { t } from "../shared/i18n";
import { Field, Fieldset, Select } from "../shared/self";
import {
  REPORT_COMPARISONS,
  REPORT_GROUPINGS,
  REPORT_MEASURES,
  type CustomReportSpec,
  type ReportComparison,
} from "./types";

export type ReportOptionsProps = {
  spec: CustomReportSpec;
  onChange: (spec: CustomReportSpec) => void;
  className?: string;
  style?: CSSProperties;
};

const NO_COMPARISON = "";

export function ReportOptions({ spec, onChange, className, style }: ReportOptionsProps) {
  const hintId = useId();
  const canCompare =
    spec.filter.from !== undefined &&
    spec.filter.to !== undefined &&
    spec.filter.from <= spec.filter.to;

  return (
    <Fieldset
      data-report-options
      legend={t("reports.custom.report")}
      legendId={`${hintId}-legend`}
      className={className}
      style={style}
    >
      <div className="grid cols-3 gap-4 filters">
        <Field htmlFor={`${hintId}-measure`} label={t("reports.custom.measure")}>
          <Select
            id={`${hintId}-measure`}
            name="measure"
            value={spec.measure}
            onChange={(event) => {
              const measure = REPORT_MEASURES.find((item) => item === event.target.value);
              if (measure) onChange({ ...spec, measure });
            }}
          >
            {REPORT_MEASURES.map((measure) => (
              <option key={measure} value={measure}>
                {t(`reports.custom.measures.${measure}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor={`${hintId}-group`} label={t("reports.custom.groupBy")}>
          <Select
            id={`${hintId}-group`}
            name="group"
            value={spec.groupBy}
            onChange={(event) => {
              const groupBy = REPORT_GROUPINGS.find((item) => item === event.target.value);
              if (groupBy) onChange({ ...spec, groupBy });
            }}
          >
            {REPORT_GROUPINGS.map((grouping) => (
              <option key={grouping} value={grouping}>
                {t(`reports.custom.groupings.${grouping}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          htmlFor={`${hintId}-compare`}
          label={t("reports.custom.compareWith")}
          description={canCompare ? undefined : t("reports.custom.compareNeedsDates")}
          descriptionId={hintId}
        >
          <Select
            id={`${hintId}-compare`}
            name="compare"
            value={canCompare ? (spec.compareWith ?? NO_COMPARISON) : NO_COMPARISON}
            disabled={!canCompare}
            aria-describedby={canCompare ? undefined : hintId}
            onChange={(event) => onChange(withComparison(spec, event.target.value))}
          >
            <option value={NO_COMPARISON}>{t("reports.custom.noComparison")}</option>
            {REPORT_COMPARISONS.map((comparison) => (
              <option key={comparison} value={comparison}>
                {t(`reports.custom.comparisons.${comparison}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Fieldset>
  );
}

function withComparison(spec: CustomReportSpec, value: string): CustomReportSpec {
  const { compareWith: _dropped, ...rest } = spec;
  const compareWith: ReportComparison | undefined = REPORT_COMPARISONS.find(
    (item) => item === value,
  );
  return compareWith === undefined ? rest : { ...rest, compareWith };
}
