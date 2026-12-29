import { useId, type CSSProperties, type ReactNode } from "react";

import { Checkbox, Fieldset } from "./self";

export type CheckboxOption<T extends string> = { value: T; label: ReactNode };

export type CheckboxGroupProps<T extends string> = {
  legend: ReactNode;
  name: string;
  options: readonly CheckboxOption<T>[];
  selected: readonly T[] | undefined;
  onChange: (selected: T[] | undefined) => void;
  className?: string;
  style?: CSSProperties;
};

export function CheckboxGroup<T extends string>({
  legend,
  name,
  options,
  selected,
  onChange,
  className,
  style,
}: CheckboxGroupProps<T>) {
  const legendId = useId();

  function toggle(value: T) {
    const next = new Set(selected);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    const values = options.map((option) => option.value).filter((option) => next.has(option));
    onChange(values.length === 0 ? undefined : values);
  }

  return (
    <Fieldset
      data-checkbox-group={name}
      legend={legend}
      legendId={legendId}
      flow="row"
      className={className}
      style={style}
    >
      {options.map((option) => {
        const checked = selected?.includes(option.value) ?? false;
        return (
          <Checkbox
            key={option.value}
            name={name}
            value={option.value}
            checked={checked}
            onChange={() => toggle(option.value)}
            label={option.label}
          />
        );
      })}
    </Fieldset>
  );
}
