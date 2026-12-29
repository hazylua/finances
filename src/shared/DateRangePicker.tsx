import { useId, type CSSProperties, type ReactNode } from "react";

import { datePresets, type DateRange, type LocalDate } from "./dates";
import { t } from "./i18n";
import { Field, Fieldset, Segmented, TextInput } from "./self";

export type DateRangePickerProps = {
  value: DateRange;
  onChange: (range: DateRange) => void;
  legend?: ReactNode;
  names?: { from: string; to: string };
  today: LocalDate;
  className?: string;
  style?: CSSProperties;
};

export function DateRangePicker({
  value,
  onChange,
  legend = t("shared.dates.title"),
  names = { from: "from", to: "to" },
  today,
  className,
  style,
}: DateRangePickerProps) {
  const presets = datePresets(today);
  const isAllDates = value.from === undefined && value.to === undefined;
  const id = useId();
  const ALL = "all";
  const chosen = isAllDates
    ? ALL
    : presets.find((preset) => value.from === preset.from && value.to === preset.to)?.key;

  return (
    <Fieldset
      data-date-range
      legend={legend}
      legendId={`${id}-legend`}
      className={className}
      style={style}
    >
      <div className="row wrap gap-4">
        <Field htmlFor={`${id}-from`} label={t("shared.dates.from")}>
          <TextInput
            id={`${id}-from`}
            content="technical"
            type="date"
            name={names.from}
            value={value.from ?? ""}
            max={value.to}
            onChange={(event) => onChange({ ...value, from: event.target.value || undefined })}
          />
        </Field>
        <Field htmlFor={`${id}-to`} label={t("shared.dates.to")}>
          <TextInput
            id={`${id}-to`}
            content="technical"
            type="date"
            name={names.to}
            value={value.to ?? ""}
            min={value.from}
            onChange={(event) => onChange({ ...value, to: event.target.value || undefined })}
          />
        </Field>
      </div>
      <div data-date-presets>
        <Segmented
          label={t("shared.dates.presets")}
          options={[
            ...presets.map((preset) => ({
              value: preset.key,
              label: t(`shared.dates.ranges.${preset.key}`),
            })),
            { value: ALL, label: t("shared.dates.all") },
          ]}
          value={chosen}
          onChange={(key) => {
            const preset = presets.find((candidate) => candidate.key === key);
            onChange(preset ? { from: preset.from, to: preset.to } : {});
          }}
        />
      </div>
    </Fieldset>
  );
}
