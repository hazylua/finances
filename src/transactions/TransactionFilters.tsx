import {
  useId,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  type SubmitEvent,
} from "react";

import { AccountSelector, type AccountOverview } from "../accounts/ui";
import type { Category } from "../categories/ui";
import { CheckboxGroup } from "../shared/CheckboxGroup";
import type { LocalDate } from "../shared/dates";
import { DateRangePicker } from "../shared/DateRangePicker";
import { t } from "../shared/i18n";
import { DECIMAL_AMOUNT_PATTERN } from "../shared/money";
import { formatLocalDate } from "../shared/format";
import {
  Button,
  ButtonLink,
  Field,
  Fieldset,
  FilterChip,
  FilterMenu,
  Icon,
  TextInput,
} from "../shared/self";
import { filterToSearchParams, NO_CATEGORY_PARAM, updateFilter } from "./rules";
import { TRANSACTION_KINDS, type TransactionFilter } from "./types";

export type TransactionFiltersProps = {
  filter: TransactionFilter;
  onChange: (filter: TransactionFilter) => void;
  accounts: readonly AccountOverview[];
  categories: readonly Category[];
  action: string;
  today: LocalDate;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

export function TransactionFilters({
  filter,
  onChange,
  accounts,
  categories,
  action,
  today,
  children,
  className,
  style,
}: TransactionFiltersProps) {
  const id = useId();
  const change = (changes: Parameters<typeof updateFilter>[1]) =>
    onChange(updateFilter(filter, changes));

  function applyText(form: HTMLFormElement) {
    const field = (name: string) => {
      const input = form.elements.namedItem(name);
      return input instanceof HTMLInputElement && input.validity.valid
        ? input.value.trim()
        : undefined;
    };
    const search = field("q");
    const minAmount = field("min");
    const maxAmount = field("max");
    if (
      search !== (filter.search ?? "") ||
      minAmount !== (filter.minAmount ?? "") ||
      maxAmount !== (filter.maxAmount ?? "")
    ) {
      change({
        search: search ?? filter.search,
        minAmount: minAmount ?? filter.minAmount,
        maxAmount: maxAmount ?? filter.maxAmount,
      });
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    applyText(event.currentTarget);
  }

  const applyOnBlur = (event: FocusEvent<HTMLInputElement>) => {
    if (event.currentTarget.form) {
      applyText(event.currentTarget.form);
    }
  };

  const categoryOptions = [
    { value: NO_CATEGORY_PARAM, label: t("categories.none") },
    ...categories.map((category) => ({ value: category.id, label: category.name })),
  ];
  const sources = (filter.accountIds?.length ?? 0) + (filter.institutionIds?.length ?? 0);
  const amount =
    filter.minAmount === undefined && filter.maxAmount === undefined
      ? undefined
      : amountRange(filter);
  const dates =
    filter.from === undefined && filter.to === undefined ? undefined : dateRange(filter);
  const chips = filterChips(filter, accounts, categories);

  return (
    <search
      aria-label={t("transactions.filters.label")}
      data-transaction-filters
      className={["filter-bar", className].filter(Boolean).join(" ")}
      style={style}
    >
      <form method="get" action={action} onSubmit={submit} className="stack gap-2">
        <div className="filter-bar-row">
          <div className="filter-search">
            <Icon scope="filter-search" name="icon" glyph="search" />
            <TextInput
              id={`${id}-q`}
              key={filter.search ?? ""}
              type="search"
              name="q"
              aria-label={t("transactions.filters.searchLabel")}
              placeholder={t("transactions.filters.search")}
              defaultValue={filter.search ?? ""}
              onBlur={applyOnBlur}
            />
          </div>
          <FilterMenu label={t("transactions.filters.dates")} value={dates} data-filter="dates">
            <DateRangePicker
              today={today}
              value={{ from: filter.from, to: filter.to }}
              onChange={(range) => change({ from: range.from, to: range.to })}
            />
          </FilterMenu>
          <FilterMenu
            label={t("transactions.filters.accounts")}
            value={sources === 0 ? undefined : String(sources)}
            data-filter="accounts"
          >
            <AccountSelector
              accounts={accounts}
              value={{ accountIds: filter.accountIds, institutionIds: filter.institutionIds }}
              onChange={(selection) => change(selection)}
            />
          </FilterMenu>
          <FilterMenu
            label={t("transactions.filters.type")}
            value={count(filter.kinds)}
            data-filter="kinds"
          >
            <CheckboxGroup
              legend={t("transactions.filters.type")}
              name="kind"
              options={TRANSACTION_KINDS.map((kind) => ({
                value: kind,
                label: t(`transactions.kinds.${kind}`),
              }))}
              selected={filter.kinds}
              onChange={(kinds) => change({ kinds })}
            />
          </FilterMenu>
          <FilterMenu
            label={t("transactions.filters.category")}
            value={count(filter.categoryIds)}
            data-filter="categories"
          >
            <CheckboxGroup
              legend={t("transactions.filters.category")}
              name="category"
              options={categoryOptions}
              selected={filter.categoryIds?.map((categoryId) => categoryId ?? NO_CATEGORY_PARAM)}
              onChange={(values) =>
                change({
                  categoryIds: values?.map((value) => (value === NO_CATEGORY_PARAM ? null : value)),
                })
              }
            />
          </FilterMenu>
          <FilterMenu label={t("transactions.filters.amount")} value={amount} data-filter="amount">
            <Fieldset
              data-amount-range
              legend={t("transactions.filters.amount")}
              legendId={`${id}-amount`}
            >
              <div className="grid cols-2 gap-4">
                <Field htmlFor={`${id}-min`} label={t("transactions.filters.atLeast")}>
                  <TextInput
                    id={`${id}-min`}
                    key={filter.minAmount ?? ""}
                    name="min"
                    inputMode="decimal"
                    pattern={DECIMAL_AMOUNT_PATTERN.source}
                    title={t("transactions.filters.amountFormat")}
                    defaultValue={filter.minAmount ?? ""}
                    onBlur={applyOnBlur}
                  />
                </Field>
                <Field htmlFor={`${id}-max`} label={t("transactions.filters.atMost")}>
                  <TextInput
                    id={`${id}-max`}
                    key={filter.maxAmount ?? ""}
                    name="max"
                    inputMode="decimal"
                    pattern={DECIMAL_AMOUNT_PATTERN.source}
                    title={t("transactions.filters.amountFormat")}
                    defaultValue={filter.maxAmount ?? ""}
                    onBlur={applyOnBlur}
                  />
                </Field>
              </div>
            </Fieldset>
          </FilterMenu>
          <Button type="submit" className="filter-apply">
            {t("transactions.filters.apply")}
          </Button>
        </div>
        {children === undefined ? null : <div className="filter-bar-row">{children}</div>}
        {chips.length === 0 ? null : (
          <div className="filter-bar-row" data-filter-chips>
            {chips.map((chip) => {
              const next = updateFilter(filter, chip.without);
              return (
                <FilterChip
                  key={`${chip.name}-${chip.value}`}
                  name={chip.name}
                  value={chip.value}
                  href={`${action}?${filterToSearchParams(next).toString()}`.replace(/\?$/, "")}
                  onClick={(event) => {
                    event.preventDefault();
                    onChange(next);
                  }}
                />
              );
            })}
            <ButtonLink
              variant="ghost"
              size="sm"
              href={action}
              onClick={(event) => {
                event.preventDefault();
                onChange({});
              }}
            >
              {t("transactions.filters.clear")}
            </ButtonLink>
          </div>
        )}
      </form>
    </search>
  );
}

function dateRange(filter: TransactionFilter): string {
  return t("transactions.filters.range", {
    from:
      filter.from === undefined ? t("transactions.filters.start") : formatLocalDate(filter.from),
    to: filter.to === undefined ? t("transactions.filters.today") : formatLocalDate(filter.to),
  });
}

function amountRange(filter: TransactionFilter): string {
  return t("transactions.filters.range", {
    from: filter.minAmount ?? "0",
    to: filter.maxAmount ?? t("transactions.filters.anyAmount"),
  });
}

function count(values: readonly unknown[] | undefined): string | undefined {
  return values === undefined || values.length === 0 ? undefined : String(values.length);
}

type Chip = {
  name: string;
  value: string;
  without: Parameters<typeof updateFilter>[1];
};

function filterChips(
  filter: TransactionFilter,
  accounts: readonly AccountOverview[],
  categories: readonly Category[],
): Chip[] {
  const chips: Chip[] = [];
  if (filter.search !== undefined) {
    chips.push({
      name: t("transactions.filters.search"),
      value: filter.search,
      without: { search: undefined },
    });
  }
  if (filter.from !== undefined || filter.to !== undefined) {
    chips.push({
      name: t("transactions.filters.dates"),
      value: dateRange(filter),
      without: { from: undefined, to: undefined },
    });
  }
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const institutionNames = new Map(
    accounts.map((account) => [account.institution.id, account.institution.name]),
  );
  const sources = [
    ...(filter.institutionIds ?? []).map(
      (id) => institutionNames.get(id) ?? t("transactions.filters.unknownInstitution"),
    ),
    ...(filter.accountIds ?? []).map(
      (id) => accountNames.get(id) ?? t("transactions.filters.unknownAccount"),
    ),
  ];
  if (sources.length > 0) {
    chips.push({
      name: t("transactions.filters.account"),
      value:
        sources.length === 1 ? (sources[0] ?? "") : t("accounts.count", { count: sources.length }),
      without: { accountIds: undefined, institutionIds: undefined },
    });
  }
  if (filter.kinds !== undefined && filter.kinds.length > 0) {
    chips.push({
      name: t("transactions.filters.type"),
      value: filter.kinds.map((kind) => t(`transactions.kinds.${kind}`)).join(", "),
      without: { kinds: undefined },
    });
  }
  if (filter.categoryIds !== undefined && filter.categoryIds.length > 0) {
    const names = new Map(categories.map((category) => [category.id, category.name]));
    const labels = filter.categoryIds.map((id) =>
      id === null
        ? t("categories.none")
        : (names.get(id) ?? t("transactions.filters.unknownCategory")),
    );
    chips.push({
      name: t("transactions.filters.category"),
      value:
        labels.length === 1 ? (labels[0] ?? "") : t("categories.count", { count: labels.length }),
      without: { categoryIds: undefined },
    });
  }
  if (filter.minAmount !== undefined || filter.maxAmount !== undefined) {
    chips.push({
      name: t("transactions.filters.amount"),
      value: amountRange(filter),
      without: { minAmount: undefined, maxAmount: undefined },
    });
  }
  return chips;
}
