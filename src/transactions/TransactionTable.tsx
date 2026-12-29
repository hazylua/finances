import {
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import {
  createContext,
  Fragment,
  useContext,
  useId,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from "react";

import type { AccountOverview } from "../accounts/ui";
import { categorySeriesName, CategorySelector, type Category } from "../categories/ui";
import {
  formatAmountValue,
  formatLocalDate,
  formatMoney,
  formatWeekdayDayMonth,
} from "../shared/format";
import { t } from "../shared/i18n";
import { toDecimalString } from "../shared/money";
import {
  Amount,
  Button,
  Category as CategoryMark,
  Checkbox,
  Dot,
  Pagination,
  Select,
  Table,
  TableCell,
  TableFooter,
  TableGroup,
  TableHead,
  TableHeadCell,
  TableHeadName,
  TableHeadNumber,
  TableNumber,
  TableRow,
} from "../shared/self";
import { isRefundCandidate, type ClassifiedTransaction } from "./rules";
import {
  TRANSACTION_PAGE_SIZES,
  TRANSACTION_SORT_COLUMNS,
  type TransactionPageSize,
  type TransactionSort,
} from "./types";

const features = tableFeatures({ rowSortingFeature, rowPaginationFeature });

const helper = createColumnHelper<typeof features, ClassifiedTransaction>();

function toSortingState(sort: TransactionSort | undefined): SortingState {
  return sort ? [{ id: sort.column, desc: sort.direction === "desc" }] : [];
}

function fromSortingState(state: SortingState): TransactionSort | undefined {
  const [first] = state;
  if (first === undefined) {
    return undefined;
  }
  const column = TRANSACTION_SORT_COLUMNS.find((candidate) => candidate === first.id);
  return column === undefined ? undefined : { column, direction: first.desc ? "desc" : "asc" };
}

function resolve<T>(updater: Updater<T>, current: T): T {
  return typeof updater === "function" ? (updater as (old: T) => T)(current) : updater;
}

type Categorizing = {
  categories: readonly Category[];
  onCategorize: ((transactionId: string, categoryId: string | null) => void) | undefined;
  onMarkRefund: ((transactionId: string) => void) | undefined;
  savingIds: ReadonlySet<string> | undefined;
};

const CategorizingContext = createContext<Categorizing>({
  categories: [],
  onCategorize: undefined,
  onMarkRefund: undefined,
  savingIds: undefined,
});

function RefundButton({ transaction }: { transaction: ClassifiedTransaction }) {
  const { onMarkRefund, savingIds } = useContext(CategorizingContext);
  if (!onMarkRefund || !isRefundCandidate(transaction)) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      data-mark-refund
      disabled={savingIds?.has(transaction.id) ?? false}
      onClick={() => onMarkRefund(transaction.id)}
      aria-label={t("transactions.markRefundFor", {
        description: transaction.description,
        date: formatLocalDate(transaction.date),
      })}
    >
      {t("transactions.markRefund")}
    </Button>
  );
}

function CategoryCell({ transaction }: { transaction: ClassifiedTransaction }) {
  const { categories, onCategorize, savingIds } = useContext(CategorizingContext);
  const series = categorySeriesName(transaction.categoryId);
  if (!onCategorize) {
    const category = categories.find((candidate) => candidate.id === transaction.categoryId);
    return <CategoryMark series={series}>{category?.name ?? t("categories.none")}</CategoryMark>;
  }
  return (
    <span className="category-edit">
      <CategoryMark series={series} aria-hidden="true">
        {null}
      </CategoryMark>
      <CategorySelector
        className="category-cell"
        categories={categories}
        value={transaction.categoryId}
        onChange={(categoryId) => onCategorize(transaction.id, categoryId)}
        disabled={savingIds?.has(transaction.id) ?? false}
        aria-label={t("transactions.categoryFor", {
          description: transaction.description,
          date: formatLocalDate(transaction.date),
        })}
      />
    </span>
  );
}

function buildColumns(accounts: readonly AccountOverview[]) {
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  return helper.columns([
    helper.accessor("date", {
      header: t("transactions.columns.date"),
      cell: (info) => <time dateTime={info.getValue()}>{formatLocalDate(info.getValue())}</time>,
    }),
    helper.accessor("description", {
      header: t("transactions.columns.description"),
      cell: (info) => info.getValue(),
    }),
    helper.accessor((row) => accountNames.get(row.accountId) ?? "", {
      id: "account",
      header: t("transactions.columns.account"),
    }),
    helper.accessor("categoryId", {
      header: t("transactions.columns.categoryId"),
      enableSorting: false,
      cell: (info) => <CategoryCell transaction={info.row.original} />,
    }),
    helper.accessor((row) => row.cashFlow.kind, {
      id: "kind",
      header: t("transactions.columns.kind"),
      cell: (info) => t(`transactions.kinds.${info.getValue()}`),
    }),
    helper.accessor("status", {
      header: t("transactions.columns.status"),
      cell: (info) => t(`transactions.statuses.${info.getValue()}`),
    }),
    helper.accessor((row) => row.amount.amount, {
      id: "amount",
      header: t("transactions.columns.amount"),
      cell: (info) => formatMoney(info.row.original.amount),
    }),
  ]);
}

export type TransactionTableProps = {
  transactions: readonly ClassifiedTransaction[];
  total: number;
  sort: TransactionSort | undefined;
  onSortChange: (sort: TransactionSort | undefined) => void;
  pageIndex: number;
  pageSize: TransactionPageSize;
  onPageChange: (page: { pageIndex: number; pageSize: TransactionPageSize }) => void;
  accounts: readonly AccountOverview[];
  categories: readonly Category[];
  onCategorize?: (transactionId: string, categoryId: string | null) => void;
  onMarkRefund?: (transactionId: string) => void;
  savingIds?: ReadonlySet<string>;
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (ids: ReadonlySet<string>) => void;
  toolbar?: ReactNode;
  frame?: "framed" | "in-panel";
  className?: string;
  style?: CSSProperties;
};

export function TransactionTable({
  transactions,
  total,
  sort,
  onSortChange,
  pageIndex,
  pageSize,
  onPageChange,
  accounts,
  categories,
  onCategorize,
  onMarkRefund,
  savingIds,
  selectedIds,
  onSelectionChange,
  toolbar,
  frame,
  className,
  style,
}: TransactionTableProps) {
  const columns = useMemo(() => buildColumns(accounts), [accounts]);
  const categorizing = useMemo(
    () => ({ categories, onCategorize, onMarkRefund, savingIds }),
    [categories, onCategorize, onMarkRefund, savingIds],
  );

  const sorting = toSortingState(sort);
  const pagination: PaginationState = { pageIndex, pageSize };
  const table = useTable({
    features,
    columns,
    data: transactions,
    getRowId: (row) => row.id,
    manualSorting: true,
    manualPagination: true,
    enableMultiSort: false,
    rowCount: total,
    state: { sorting, pagination },
    onSortingChange: (updater) => onSortChange(fromSortingState(resolve(updater, sorting))),
    onPaginationChange: (updater) => {
      const next = resolve(updater, pagination);
      const size = TRANSACTION_PAGE_SIZES.find((candidate) => candidate === next.pageSize);
      onPageChange({ pageIndex: next.pageIndex, pageSize: size ?? pageSize });
    },
  });

  const pagerId = useId();
  if (total === 0) {
    return (
      <p data-transaction-table-empty className="muted empty">
        {t("transactions.empty")}
      </p>
    );
  }

  const pageCount = Math.max(1, table.getPageCount());
  const firstRow = pageIndex * pageSize + 1;
  const lastRow = Math.min(total, firstRow + transactions.length - 1);

  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const sortOf = (column: string) => {
    const sorted = table.getColumn(column)?.getIsSorted();
    return sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined;
  };
  const toggle = (column: string) => () => table.getColumn(column)?.toggleSorting();
  const byDate = sort === undefined || sort.column === "date";
  const rows = table.getRowModel().rows;
  const dayNets = new Map<string, bigint>();
  if (byDate) {
    for (const { original } of rows) {
      dayNets.set(original.date, (dayNets.get(original.date) ?? 0n) + original.amount.amount);
    }
  }
  const pickedOnPage = rows.filter((row) => selectedIds?.has(row.id)).length;
  const selectPage = (on: boolean) => {
    if (!onSelectionChange || !selectedIds) return;
    const next = new Set(selectedIds);
    for (const row of rows) {
      if (on) next.add(row.id);
      else next.delete(row.id);
    }
    onSelectionChange(next);
  };

  return (
    <CategorizingContext value={categorizing}>
      <Table
        data-transaction-table
        className={className}
        style={style}
        columns={5}
        frame={frame}
        lead={onSelectionChange ? "check" : "none"}
        end={onMarkRefund ? "actions" : "none"}
        label={t("transactions.title")}
        nameSort={sortOf("description") ?? "none"}
        toolbar={toolbar}
        footer={
          <TableFooter
            start={
              <>
                <label htmlFor={`${pagerId}-size`} className="page-size-label">
                  {t("transactions.rowsPerPage")}
                </label>
                <Select
                  id={`${pagerId}-size`}
                  width="hug"
                  content="technical"
                  value={pageSize}
                  onChange={(event) =>
                    table.setPagination({ pageIndex: 0, pageSize: Number(event.target.value) })
                  }
                >
                  {TRANSACTION_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </Select>
              </>
            }
            end={
              <>
                <span aria-live="polite" data-page-range>
                  {t("transactions.pageRange", { first: firstRow, last: lastRow, total })}
                </span>
                <Pagination
                  label={t("transactions.pages")}
                  pageIndex={pageIndex}
                  pageCount={pageCount}
                  onPage={(index) => table.setPageIndex(index)}
                />
              </>
            }
          />
        }
      >
        <TableHead
          lead={
            onSelectionChange ? (
              <Checkbox
                word="hidden"
                label={t("transactions.selection.page")}
                checked={pickedOnPage > 0 && pickedOnPage === rows.length}
                mixed={pickedOnPage > 0 && pickedOnPage < rows.length}
                onChange={(event) => selectPage(event.currentTarget.checked)}
              />
            ) : undefined
          }
        >
          <TableHeadName
            data-column="description"
            sort={sortOf("description")}
            onSort={toggle("description")}
          >
            {t("transactions.columns.description")}
          </TableHeadName>
          <TableHeadCell data-column="categoryId">
            {t("transactions.columns.categoryId")}
          </TableHeadCell>
          <TableHeadCell data-column="account">{t("transactions.columns.account")}</TableHeadCell>
          <TableHeadCell data-column="status">{t("transactions.columns.status")}</TableHeadCell>
          <TableHeadNumber data-column="date" sort={sortOf("date")} onSort={toggle("date")}>
            {t("transactions.columns.date")}
          </TableHeadNumber>
          <TableHeadNumber data-column="amount" sort={sortOf("amount")} onSort={toggle("amount")}>
            {t("transactions.columns.amount")}
          </TableHeadNumber>
        </TableHead>
        <tbody>
          {rows.map((row, index) => {
            const transaction = row.original;
            const opensDay = byDate && rows[index - 1]?.original.date !== transaction.date;
            const net = dayNets.get(transaction.date) ?? 0n;
            const selected = selectedIds?.has(transaction.id) ?? false;
            const select = (on: boolean) => {
              if (!onSelectionChange || !selectedIds) return;
              const next = new Set(selectedIds);
              if (on) next.add(transaction.id);
              else next.delete(transaction.id);
              onSelectionChange(next);
            };
            return (
              <Fragment key={row.id}>
                {opensDay ? (
                  <TableGroup
                    data-day={transaction.date}
                    name={formatWeekdayDayMonth(transaction.date)}
                  >
                    <TableCell data-column="categoryId" />
                    <TableCell data-column="account" />
                    <TableCell data-column="status" />
                    <TableCell data-column="date" />
                    <TableNumber data-column="amount" data-day-net>
                      {net > 0n ? "+" : net < 0n ? "−" : ""}
                      {formatAmountValue({ amount: net, currency: transaction.amount.currency })}
                    </TableNumber>
                  </TableGroup>
                ) : null}
                <TableRow
                  data-flow-kind={transaction.cashFlow.kind}
                  data-status={transaction.status}
                  data-negative={transaction.amount.amount < 0n || undefined}
                  selected={selected}
                  lead={
                    onSelectionChange ? (
                      <Checkbox
                        word="hidden"
                        label={t("transactions.selection.row", {
                          description: transaction.description,
                          date: formatLocalDate(transaction.date),
                        })}
                        checked={selected}
                        onChange={(event) => select(event.currentTarget.checked)}
                      />
                    ) : undefined
                  }
                  name={transaction.description}
                  detail={
                    transaction.counterparty === null ? undefined : (
                      <span data-counterparty>{transaction.counterparty}</span>
                    )
                  }
                  end={<RefundButton transaction={transaction} />}
                >
                  <TableCell data-column="categoryId">
                    <CategoryCell transaction={transaction} />
                  </TableCell>
                  <TableCell data-column="account" content="secondary">
                    {accountNames.get(transaction.accountId) ?? ""}
                  </TableCell>
                  <TableCell data-column="status">
                    <Dot
                      tone={transaction.status === "pending" ? "warning" : "success"}
                      word={t(`transactions.statuses.${transaction.status}`)}
                      shown
                    />
                  </TableCell>
                  <TableNumber data-column="date" content="secondary">
                    <time dateTime={transaction.date}>{formatLocalDate(transaction.date)}</time>
                  </TableNumber>
                  <TableNumber data-column="amount">
                    <data value={toDecimalString(transaction.amount)}>
                      <Amount
                        flow={
                          transaction.cashFlow.kind === "transfer"
                            ? "transfer"
                            : transaction.amount.amount < 0n
                              ? "out"
                              : "in"
                        }
                        value={formatAmountValue(transaction.amount)}
                        title={formatMoney(transaction.amount)}
                      />
                    </data>
                  </TableNumber>
                </TableRow>
              </Fragment>
            );
          })}
        </tbody>
      </Table>
    </CategorizingContext>
  );
}
