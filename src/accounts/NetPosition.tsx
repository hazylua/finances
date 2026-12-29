import type { CSSProperties } from "react";

import { t } from "../shared/i18n";
import { Stat } from "../shared/self";
import { AccountBalance } from "./AccountBalance";
import { netPosition } from "./rules";
import type { Account } from "./types";

export type NetPositionProps = {
  accounts: readonly Pick<Account, "balance">[];
  className?: string;
  style?: CSSProperties;
};

export function NetPosition({ accounts, className, style }: NetPositionProps) {
  const totals = netPosition(accounts);
  if (totals.length === 0) {
    return (
      <Stat
        data-net-position
        className={className}
        style={style}
        label={t("reports.netPosition")}
        value={t("overview.netPosition.empty")}
        content="empty"
        note={t("overview.netPosition.emptyNote")}
      />
    );
  }
  return (
    <>
      {totals.map((total) => (
        <Stat
          key={total.currency}
          data-net-position
          data-currency={total.currency}
          className={className}
          style={style}
          label={
            totals.length > 1
              ? t("shared.inCurrency", {
                  label: t("reports.netPosition"),
                  currency: total.currency,
                })
              : t("reports.netPosition")
          }
          value={<AccountBalance balance={total} />}
        />
      ))}
    </>
  );
}
