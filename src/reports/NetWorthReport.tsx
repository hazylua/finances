import { t } from "../shared/i18n";
import { Section } from "../shared/self";
import { BalanceHistoryReport } from "./BalanceHistoryReport";
import type { BalanceHistory } from "./rules";

export function NetWorthReport({ history }: { history: BalanceHistory }) {
  return (
    <Section title={t("reports.netWorth.balances")} titleId="net-worth">
      <BalanceHistoryReport history={history} />
    </Section>
  );
}
