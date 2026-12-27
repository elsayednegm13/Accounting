import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Input } from './Input';
import { Skeleton } from './Skeleton';

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  cell?: (row: T) => React.ReactNode;
  accessor?: (row: T) => string | number | null | undefined;
  sortable?: boolean;
  numeric?: boolean;
  className?: string;
}

export interface DataTableProps<T> {
  columns: ReadonlyArray<DataTableColumn<T>>;
  data: ReadonlyArray<T>;
  getRowKey: (row: T, index: number) => string;
  searchable?: boolean;
  searchPlaceholder?: string;
  toolbar?: React.ReactNode;
  pageSize?: number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  maxHeightClassName?: string;
  className?: string;
}

type SortDirection = 'asc' | 'desc';

export function DataTable<T>({
  columns,
  data,
  getRowKey,
  searchable = true,
  searchPlaceholder = 'Search...',
  toolbar,
  pageSize = 10,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription,
  onRowClick,
  maxHeightClassName = 'max-h-[540px]',
  className,
}: DataTableProps<T>): React.JSX.Element {
  const [query, setQuery] = React.useState('');
  const [sortKey, setSortKey] = React.useState<string | null>(null);
  const [sortDir, setSortDir] = React.useState<SortDirection>('asc');
  const [page, setPage] = React.useState(1);

  const getCellSortValue = React.useCallback(
    (row: T, col: DataTableColumn<T>): string | number => {
      if (col.accessor) {
        const val = col.accessor(row);
        return val ?? '';
      }
      const record = row as Record<string, unknown>;
      const raw = record[col.key];
      if (typeof raw === 'number' || typeof raw === 'string') {
        return raw;
      }
      return '';
    },
    []
  );

  const filteredData = React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return [...data];
    }
    return data.filter((row) =>
      columns.some((col) => {
        const val = getCellSortValue(row, col);
        return String(val).toLowerCase().includes(trimmed);
      })
    );
  }, [columns, data, getCellSortValue, query]);

  const sortedData = React.useMemo(() => {
    if (!sortKey) {
      return filteredData;
    }
    const targetCol = columns.find((c) => c.key === sortKey);
    if (!targetCol) {
      return filteredData;
    }

    return [...filteredData].sort((a, b) => {
      const valA = getCellSortValue(a, targetCol);
      const valB = getCellSortValue(b, targetCol);

      let cmp: number;
      if (typeof valA === 'number' && typeof valB === 'number') {
        cmp = valA - valB;
      } else {
        cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [columns, filteredData, getCellSortValue, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);

  React.useEffect(() => {
    setPage(1);
  }, [query, sortKey, sortDir]);

  const pagedRows = React.useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [pageSize, safePage, sortedData]);

  const handleSort = (key: string): void => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-slate-200/80 bg-[var(--ui-surface)] shadow-[var(--ui-shadow-card)] dark:border-slate-800',
        className
      )}
    >
      {(searchable || toolbar !== undefined) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            {searchable && (
              <div className="w-full max-w-xs">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  startAddon={<Search className="h-4 w-4" />}
                  aria-label={searchPlaceholder}
                />
              </div>
            )}
            {toolbar}
          </div>
          {searchable && (
            <span
              dir="ltr"
              className="rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-xs font-semibold text-ink-secondary whitespace-nowrap tabular-nums dark:border-slate-700 dark:bg-slate-800"
            >
              {sortedData.length} / {data.length}
            </span>
          )}
        </div>
      )}

      <div className={cn('overflow-auto', maxHeightClassName)}>
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-ink-secondary backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/80">
            <tr>
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      'px-4 py-3 whitespace-nowrap',
                      col.numeric ? 'text-end' : 'text-start',
                      col.className
                    )}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className={cn(
                          'inline-flex items-center gap-1.5 font-semibold hover:text-ink-primary cursor-pointer',
                          col.numeric && 'flex-row-reverse'
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-brand-primary" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-brand-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-45" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`}>
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3.5">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  ))}
                </tr>
              ))
            ) : pagedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8">
                  <EmptyState title={emptyTitle} description={emptyDescription} />
                </td>
              </tr>
            ) : (
              pagedRows.map((row, idx) => (
                <tr
                  key={getRowKey(row, idx)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/45',
                    onRowClick && 'cursor-pointer'
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-4 py-3.5 text-ink-primary',
                        col.numeric ? 'text-end tabular-nums' : 'text-start',
                        col.className
                      )}
                    >
                      {col.cell ? col.cell(row) : String(getCellSortValue(row, col))}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/50 px-4 py-2.5 text-xs text-ink-secondary dark:border-slate-800 dark:bg-slate-900/40">
          <span dir="ltr" className="font-semibold tabular-nums">
            {safePage} / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
