import { formatMoney } from "../shared/format";
import { toDecimalString, type Money } from "../shared/money";

export type AccountBalanceProps = {
  balance: Money;
  className?: string;
};

export function AccountBalance({ balance, className }: AccountBalanceProps) {
  return (
    <data
      value={toDecimalString(balance)}
      data-account-balance
      data-negative={balance.amount < 0n || undefined}
      className={className}
    >
      {formatMoney(balance)}
    </data>
  );
}
