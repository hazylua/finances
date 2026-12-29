import { useId, type CSSProperties, type ReactNode } from "react";

import { t } from "../shared/i18n";
import { Button, Checkbox, Fieldset } from "../shared/self";

import {
  groupByInstitution,
  isAllAccounts,
  toggleAccount,
  toggleInstitution,
  type SourceSelection,
} from "./selection";
import type { AccountOverview } from "./types";

export type AccountSelectorProps = {
  accounts: readonly AccountOverview[];
  value: SourceSelection;
  onChange: (selection: SourceSelection) => void;
  legend?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

export function AccountSelector({
  accounts,
  value,
  onChange,
  legend = t("accounts.title"),
  className,
  style,
}: AccountSelectorProps) {
  const isAll = isAllAccounts(value);
  const legendId = useId();
  return (
    <Fieldset
      data-account-selector
      legend={legend}
      legendId={legendId}
      className={className}
      style={style}
    >
      <div>
        <Button
          size="sm"
          aria-pressed={isAll}
          data-active={isAll || undefined}
          onClick={() => onChange({})}
        >
          {t("accounts.all")}
        </Button>
      </div>
      {groupByInstitution(accounts).map(({ institution, accounts: institutionAccounts }) => {
        const isInstitutionSelected = value.institutionIds?.includes(institution.id) ?? false;
        return (
          <fieldset
            key={institution.id}
            aria-label={institution.name}
            data-institution={institution.id}
            className="plain-group stack gap-2"
          >
            <Checkbox
              name="institution"
              value={institution.id}
              checked={isInstitutionSelected}
              onChange={() => onChange(toggleInstitution(value, institution.id, accounts))}
              label={institution.name}
            />
            <div className="stack gap-2 ps-6">
              {institutionAccounts.map((account) => (
                <Checkbox
                  key={account.id}
                  name="account"
                  value={account.id}
                  checked={
                    isInstitutionSelected || (value.accountIds?.includes(account.id) ?? false)
                  }
                  disabled={isInstitutionSelected}
                  onChange={() => onChange(toggleAccount(value, account.id))}
                  label={account.name}
                />
              ))}
            </div>
          </fieldset>
        );
      })}
    </Fieldset>
  );
}
