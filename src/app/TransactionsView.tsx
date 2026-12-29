import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import type { AccountOverview } from "../accounts/ui";
import { CategorySelector, type Category } from "../categories/ui";
import { categoriesQuery } from "../categories/queries";
import { reportKeys, transactionPageQuery } from "../reports/queries";
import { appUrl } from "../shared/app-url";
import type { LocalDate } from "../shared/dates";
import { t } from "../shared/i18n";
import { useUrlState } from "../shared/url-state";
import { categorizeTransaction, markTransactionAsRefund } from "../transactions/queries";
import {
  filterToSearchParams,
  filterUrlCodec,
  isRefundCandidate,
  TRANSACTION_PAGE_SIZES,
  TransactionFilters,
  TransactionTable,
  type ClassifiedTransaction,
  type Page,
  type TransactionFilter,
  type TransactionPageSize,
  type TransactionSort,
} from "../transactions/ui";
import { BulkBar, Button, Notice, TableToolbar, PageLead, PageSheet } from "../shared/self";
import { failureCause } from "./failure-cause";
import { linkParamNames, type LinkParam } from "./link-params";
import { QueryRoot } from "./QueryRoot";

export const FIRST_TRANSACTION_PAGE: { pageIndex: number; pageSize: TransactionPageSize } = {
  pageIndex: 0,
  pageSize: TRANSACTION_PAGE_SIZES[0],
};

export type TransactionsViewProps = {
  initialFilter: TransactionFilter;
  ignoredParams: LinkParam[];
  today: LocalDate;
  firstPage: Page<ClassifiedTransaction>;
  accounts: AccountOverview[];
  categories: Category[];
};

export function TransactionsView(props: TransactionsViewProps) {
  return (
    <QueryRoot
      seed={[
        [
          transactionPageQuery({ filter: props.initialFilter, ...FIRST_TRANSACTION_PAGE }).queryKey,
          props.firstPage,
        ],
        [categoriesQuery().queryKey, props.categories],
      ]}
    >
      <Transactions {...props} />
    </QueryRoot>
  );
}

function Transactions({ initialFilter, ignoredParams, today, accounts }: TransactionsViewProps) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useUrlState(initialFilter, filterUrlCodec);
  const categories = useQuery(categoriesQuery());

  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());
  const { mutate: categorize, error: categorizeError } = useMutation({
    mutationFn: categorizeTransaction,
    onMutate: async ({ transactionId, categoryId }) => {
      setSavingIds((ids) => new Set(ids).add(transactionId));
      await queryClient.cancelQueries({ queryKey: reportKeys.all });
      queryClient.setQueriesData<Page<ClassifiedTransaction>>(
        { queryKey: reportKeys.transactionPages },
        (page) =>
          page && {
            ...page,
            rows: page.rows.map((row) => (row.id === transactionId ? { ...row, categoryId } : row)),
          },
      );
    },
    onSettled: async (_data, _error, { transactionId }) => {
      await queryClient.invalidateQueries({ queryKey: reportKeys.all });
      setSavingIds((ids) => {
        const next = new Set(ids);
        next.delete(transactionId);
        return next;
      });
    },
  });
  const onCategorize = useCallback(
    (transactionId: string, categoryId: string | null) => categorize({ transactionId, categoryId }),
    [categorize],
  );

  const { mutate: markRefund, error: refundError } = useMutation({
    mutationFn: markTransactionAsRefund,
    onMutate: ({ transactionId }) => setSavingIds((ids) => new Set(ids).add(transactionId)),
    onSettled: async (_data, _error, { transactionId }) => {
      await queryClient.invalidateQueries({ queryKey: reportKeys.all });
      setSavingIds((ids) => {
        const next = new Set(ids);
        next.delete(transactionId);
        return next;
      });
    },
  });
  const onMarkRefund = useCallback(
    (transactionId: string) => markRefund({ transactionId }),
    [markRefund],
  );

  const categoryList = categories.data ?? [];

  return (
    <>
      <PageLead>
        {filter === initialFilter && ignoredParams.length > 0 ? (
          <Notice tone="warning">
            {t("transactions.filters.ignored", { names: linkParamNames(ignoredParams) })}
          </Notice>
        ) : null}
        <TransactionFilters
          filter={filter}
          onChange={setFilter}
          accounts={accounts}
          categories={categoryList}
          action={appUrl("/transactions")}
          today={today}
        />
        {categorizeError ? (
          <Notice kind="failure" tone="danger">
            {t("transactions.errors.categorize", { cause: failureCause(categorizeError) })}
          </Notice>
        ) : null}
        {refundError ? (
          <Notice kind="failure" tone="danger">
            {t("transactions.errors.refund", { cause: failureCause(refundError) })}
          </Notice>
        ) : null}
      </PageLead>
      <TransactionResults
        key={filterToSearchParams(filter).toString()}
        filter={filter}
        accounts={accounts}
        categories={categoryList}
        onCategorize={onCategorize}
        onMarkRefund={onMarkRefund}
        savingIds={savingIds}
      />
    </>
  );
}

type TransactionResultsProps = {
  filter: TransactionFilter;
  accounts: readonly AccountOverview[];
  categories: readonly Category[];
  onCategorize: (transactionId: string, categoryId: string | null) => void;
  onMarkRefund: (transactionId: string) => void;
  savingIds: ReadonlySet<string>;
};

function TransactionResults({
  filter,
  accounts,
  categories,
  onCategorize,
  onMarkRefund,
  savingIds,
}: TransactionResultsProps) {
  const [sort, setSort] = useState<TransactionSort | undefined>(undefined);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState<string | null>(null);
  const [page, setPage] = useState(FIRST_TRANSACTION_PAGE);
  const result = useQuery({
    ...transactionPageQuery({ filter, ...(sort ? { sort } : {}), ...page }),
    placeholderData: keepPreviousData,
  });
  const total = result.data?.total ?? 0;
  const rows = result.data?.rows ?? [];
  const picked = rows.filter((row) => selected.has(row.id));
  const refundable = picked.filter((row) => isRefundCandidate(row));

  const bulkBar =
    picked.length === 0 ? undefined : (
      <BulkBar
        count={picked.length}
        onClear={() => setSelected(new Set())}
        actions={
          <>
            <CategorySelector
              held="bulk-bar.action"
              categories={categories}
              value={bulkCategory}
              onChange={setBulkCategory}
              aria-label={t("transactions.selection.category")}
            />
            <Button
              size="sm"
              onClick={() => {
                for (const row of picked) onCategorize(row.id, bulkCategory);
                setSelected(new Set());
              }}
            >
              {t("transactions.selection.setCategory")}
            </Button>
            {refundable.length === 0 ? null : (
              <Button
                size="sm"
                onClick={() => {
                  for (const row of refundable) onMarkRefund(row.id);
                  setSelected(new Set());
                }}
              >
                {t("transactions.markRefund")}
              </Button>
            )}
          </>
        }
      />
    );

  return (
    <section aria-label={t("transactions.results")} aria-busy={result.isFetching}>
      {result.error ? (
        <PageLead>
          <Notice kind="failure" tone="danger">
            {t("transactions.errors.load", { cause: failureCause(result.error) })}
          </Notice>
        </PageLead>
      ) : null}
      <PageSheet>
        <TransactionTable
          frame="in-panel"
          toolbar={
            bulkBar ?? (
              <TableToolbar
                label={t("transactions.results")}
                count={t("transactions.count", { count: total })}
              />
            )
          }
          transactions={rows}
          total={total}
          sort={sort}
          onSortChange={(next) => {
            setSort(next);
            setPage((current) => ({ ...current, pageIndex: 0 }));
          }}
          pageIndex={result.data?.pageIndex ?? page.pageIndex}
          pageSize={page.pageSize}
          onPageChange={setPage}
          accounts={accounts}
          categories={categories}
          onCategorize={onCategorize}
          onMarkRefund={onMarkRefund}
          savingIds={savingIds}
          selectedIds={selected}
          onSelectionChange={setSelected}
        />
      </PageSheet>
    </section>
  );
}
