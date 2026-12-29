import type { CSSProperties } from "react";

import { t } from "../shared/i18n";
import { Select } from "../shared/self";
import type { Category } from "./types";

export type CategorySelectorProps = {
  categories: readonly Category[];
  value: string | null;
  onChange: (categoryId: string | null) => void;
  disabled?: boolean;
  id?: string;
  name?: string;
  "aria-label"?: string;
  held?: string;
  className?: string;
  style?: CSSProperties;
};

export function CategorySelector({
  categories,
  value,
  onChange,
  disabled = false,
  id,
  name,
  "aria-label": ariaLabel,
  held,
  className,
  style,
}: CategorySelectorProps) {
  const expenses = categories.filter((category) => category.kind === "expense");
  const income = categories.filter((category) => category.kind === "income");

  return (
    <Select
      held={held}
      id={id}
      name={name}
      aria-label={ariaLabel}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      data-category-selector
      className={className}
      style={style}
    >
      <option value="">{t("categories.none")}</option>
      {expenses.length > 0 ? (
        <optgroup label={t("categories.expenses")}>
          {expenses.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </optgroup>
      ) : null}
      {income.length > 0 ? (
        <optgroup label={t("categories.income")}>
          {income.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </optgroup>
      ) : null}
    </Select>
  );
}
