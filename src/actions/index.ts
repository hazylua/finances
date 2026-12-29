import { createAccountActions } from "../accounts/actions";
import { database } from "../app/database";
import { syncDependencies } from "../app/jobs";
import { createCategoryActions } from "../categories/actions";
import { secretBox } from "../app/providers";
import { createConnectionActions } from "../connections/actions";
import { createOrganizzeActions } from "../organizze/actions";
import { createReportActions } from "../reports/actions";
import { createSyncActions } from "../sync/actions";
import { createTransactionActions } from "../transactions/actions";
import { createTransferActions } from "../transfers/actions";

export const server = {
  accounts: createAccountActions(database),
  categories: createCategoryActions(database),
  connections: createConnectionActions(database),
  organizze: createOrganizzeActions({ db: database, secretBox }),
  reports: createReportActions(database),
  sync: createSyncActions(syncDependencies),
  transactions: createTransactionActions(database),
  transfers: createTransferActions(database),
};
