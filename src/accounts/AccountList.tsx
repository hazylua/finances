import { Fragment, type CSSProperties } from "react";

import { t } from "../shared/i18n";
import {
  Chip,
  Link,
  Table,
  TableHead,
  TableHeadName,
  TableHeadNumber,
  TableCell,
  TableGroup,
  TableHeadCell,
  TableNumber,
  TableRow,
} from "../shared/self";
import { AccountBalance } from "./AccountBalance";
import { groupByInstitution } from "./selection";
import type { AccountOverview } from "./types";

export type AccountListProps = {
  accounts: readonly AccountOverview[];
  hrefFor?: (account: AccountOverview) => string;
  frame?: "framed" | "in-panel";
  className?: string;
  style?: CSSProperties;
};

export function AccountList({ accounts, hrefFor, frame, className, style }: AccountListProps) {
  if (accounts.length === 0) {
    return (
      <p data-account-list-empty className="muted">
        {t("accounts.empty")}
      </p>
    );
  }
  return (
    <Table
      data-account-list
      columns={2}
      frame={frame}
      caption={t("accounts.byInstitution")}
      className={className}
      style={style}
    >
      <TableHead>
        <TableHeadName>{t("accounts.account")}</TableHeadName>
        <TableHeadCell>{t("accounts.type")}</TableHeadCell>
        <TableHeadNumber>{t("accounts.balance")}</TableHeadNumber>
      </TableHead>
      <tbody>
        {groupByInstitution(accounts).map(({ institution, accounts: institutionAccounts }) => (
          <Fragment key={institution.id}>
            <TableGroup data-institution={institution.id} name={institution.name}>
              <TableCell data-account-count>
                {t("accounts.count", { count: institutionAccounts.length })}
              </TableCell>
            </TableGroup>
            {institutionAccounts.map((account) => {
              const note =
                account.connectionStatus === "active"
                  ? null
                  : t(`accounts.connectionNotes.${account.connectionStatus}`);
              return (
                <TableRow
                  key={account.id}
                  data-account-kind={account.kind}
                  data-connection-status={account.connectionStatus}
                  name={
                    hrefFor ? (
                      <Link tone="quiet" href={hrefFor(account)}>
                        {account.name}
                      </Link>
                    ) : (
                      account.name
                    )
                  }
                >
                  <TableCell content="secondary">
                    <span data-account-kind-label>{t(`accounts.kinds.${account.kind}`)}</span>
                    {note === null ? null : (
                      <Chip tone="warning" data-connection-note>
                        {note}
                      </Chip>
                    )}
                  </TableCell>
                  <TableNumber>
                    <AccountBalance balance={account.balance} />
                  </TableNumber>
                </TableRow>
              );
            })}
          </Fragment>
        ))}
      </tbody>
    </Table>
  );
}
