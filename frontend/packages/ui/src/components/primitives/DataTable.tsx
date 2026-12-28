import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useOptionalAccountingUi } from '../../providers/AccountingUiProvider';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Input } from './Input';
import { Select } from './Select';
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

export interface ServerPaginationConfig {
  page: number;
  perPage: number;
  total: number;
  lastPage: number;
  from?: number | null;
  to?: number | null;
  onPageChange: (page: number) => void;
  onPerPageChange?: (perPage: number) => void;
}

export interface DataTableProps<T> {
  columns: ReadonlyArray<DataTableColumn<T>>;
  data: ReadonlyArray<T>;
  getRowKey: (row: T, index: number) => string;
  searchable?: boolean;
  searchPlaceholder?: string;
  toolbar?: React.ReactNode;
  /** Default client-side page size (defaults to 15). Ignored when `serverPagination` is supplied. */
  pageSize?: number;
  /** Selectable rows-per-page options. Defaults to [15, 25, 50, 100]. */
  pageSizeOptions?: ReadonlyArray<number>;
  /** Server-side pagination control. When omitted, automatic client-side pagination is enabled. */
  serverPagination?: ServerPaginationConfig;
  /** Disable pagination footer completely if desired. Defaults to true. */
  paginated?: boolean;
  /** Override pagination label language ('ar' | 'en'). Auto-detected from UI context when omitted. */
  locale?: 'ar' | 'en';
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  maxHeightClassName?: string;
  className?: string;
}

type SortDirection = 'asc' | 'desc';

const DEFAULT_PAGE_SIZE_OPTIONS = [15, 25, 50, 100] as const;

function buildCompactPageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    pages.push('ellipsis');
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p);
  }
  if (windowEnd < totalPages - 1) {
    pages.push('ellipsis');
  }
  pages.push(totalPages);

  return pages;
}

export function DataTable<T>({
  columns,
  data,
  getRowKey,
  searchable = true,
  searchPlaceholder = 'Search...',
  toolbar,
  pageSize = 15,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  serverPagination,
  paginated = true,
  locale,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription,
  onRowClick,
  maxHeightClassName,
  className,
}: DataTableProps<T>): React.JSX.Element {
  const ui = useOptionalAccountingUi();
  const isAr = React.useMemo(() => {
    if (locale) return locale === 'ar';
    if (ui) return ui.direction === 'rtl';
    if (typeof document !== 'undefined' && document.documentElement.dir) {
      return document.documentElement.dir === 'rtl';
    }
    return true;
  }, [locale, ui]);

  const [query, setQuery] = React.useState('');
  const [sortKey, setSortKey] = React.useState<string | null>(null);
  const [sortDir, setSortDir] = React.useState<SortDirection>('asc');
  const [clientPage, setClientPage] = React.useState(1);
  const [clientPageSize, setClientPageSize] = React.useState(pageSize);

  React.useEffect(() => {
    setClientPageSize(pageSize);
  }, [pageSize]);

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

  React.useEffect(() => {
    setClientPage(1);
  }, [query, sortKey, sortDir, clientPageSize]);

  const isServer = serverPagination !== undefined;
  const effectivePerPage = isServer ? Math.max(1, serverPagination.perPage) : Math.max(1, clientPageSize);
  const effectiveTotal = isServer ? Math.max(0, serverPagination.total) : sortedData.length;
  const effectiveTotalPages = isServer
    ? Math.max(1, serverPagination.lastPage || Math.ceil(effectiveTotal / effectivePerPage))
    : Math.max(1, Math.ceil(sortedData.length / effectivePerPage));
  const effectivePage = isServer
    ? Math.min(Math.max(1, serverPagination.page), effectiveTotalPages)
    : Math.min(Math.max(1, clientPage), effectiveTotalPages);

  const displayRows = React.useMemo(() => {
    if (isServer || !paginated) {
      return sortedData;
    }
    const start = (effectivePage - 1) * effectivePerPage;
    return sortedData.slice(start, start + effectivePerPage);
  }, [effectivePage, effectivePerPage, isServer, paginated, sortedData]);

  const rangeFrom = React.useMemo(() => {
    if (effectiveTotal === 0) return 0;
    if (isServer && serverPagination.from !== undefined && serverPagination.from !== null) {
      return serverPagination.from;
    }
    return (effectivePage - 1) * effectivePerPage + 1;
  }, [effectivePage, effectivePerPage, effectiveTotal, isServer, serverPagination?.from]);

  const rangeTo = React.useMemo(() => {
    if (effectiveTotal === 0) return 0;
    if (isServer && serverPagination.to !== undefined && serverPagination.to !== null) {
      return serverPagination.to;
    }
    return Math.min(effectiveTotal, effectivePage * effectivePerPage);
  }, [effectivePage, effectivePerPage, effectiveTotal, isServer, serverPagination?.to]);

  const normalizedSizeOptions = React.useMemo(() => {
    const merged = Array.from(new Set([...pageSizeOptions, effectivePerPage])).sort((a, b) => a - b);
    return merged;
  }, [effectivePerPage, pageSizeOptions]);

  const handleSort = (key: string): void => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handlePageSelect = (nextPage: number): void => {
    const clamped = Math.min(Math.max(1, nextPage), effectiveTotalPages);
    if (isServer) {
      serverPagination.onPageChange(clamped);
    } else {
      setClientPage(clamped);
    }
  };

  const handlePerPageSelect = (nextPerPage: number): void => {
    if (isServer) {
      serverPagination.onPerPageChange?.(nextPerPage);
    } else {
      setClientPageSize(nextPerPage);
      setClientPage(1);
    }
  };

  const compactPages = React.useMemo(
    () => buildCompactPageNumbers(effectivePage, effectiveTotalPages),
    [effectivePage, effectiveTotalPages]
  );

  const showFooter = paginated && !loading && effectiveTotal > 0;
  const canChangePerPage = !isServer || typeof serverPagination.onPerPageChange === 'function';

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
              {isServer ? `${displayRows.length} / ${effectiveTotal}` : `${sortedData.length} / ${data.length}`}
            </span>
          )}
        </div>
      )}

      <div className={cn('overflow-x-auto', maxHeightClassName ? ['overflow-y-auto', maxHeightClassName] : undefined)}>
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
            ) : displayRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8">
                  <EmptyState title={emptyTitle} description={emptyDescription} />
                </td>
              </tr>
            ) : (
              displayRows.map((row, idx) => (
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

      {showFooter && (
        <div
          data-testid="datatable-pagination"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-4 py-3 text-xs text-ink-secondary dark:border-slate-800 dark:bg-slate-900/45"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span data-testid="datatable-range-summary" className="font-medium tabular-nums">
              {isAr
                ? `عرض ${rangeFrom}–${rangeTo} من أصل ${effectiveTotal}`
                : `Showing ${rangeFrom}–${rangeTo} of ${effectiveTotal}`}
            </span>

            {canChangePerPage && (
              <div className="flex items-center gap-2">
                <span className="text-ink-muted whitespace-nowrap">
                  {isAr ? 'صفوف/صفحة:' : 'Rows:'}
                </span>
                <Select
                  size="sm"
                  wrapperClassName="w-20"
                  aria-label={isAr ? 'عدد الصفوف في الصفحة' : 'Rows per page'}
                  value={String(effectivePerPage)}
                  onChange={(e) => handlePerPageSelect(Number(e.target.value) || 15)}
                  className="tabular-nums"
                >
                  {normalizedSizeOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={effectivePage <= 1}
              onClick={() => handlePageSelect(effectivePage - 1)}
              aria-label={isAr ? 'الصفحة السابقة' : 'Previous page'}
            >
              <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span className="hidden sm:inline">{isAr ? 'السابق' : 'Previous'}</span>
            </Button>

            {compactPages.map((entry, idx) =>
              entry === 'ellipsis' ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-1.5 text-ink-muted select-none"
                  aria-hidden="true"
                >
                  …
                </span>
              ) : (
                <button
                  key={`page-${entry}`}
                  type="button"
                  onClick={() => handlePageSelect(entry)}
                  aria-current={entry === effectivePage ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                    entry === effectivePage
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-foreground)] shadow-xs'
                      : 'border border-transparent text-ink-secondary hover:border-slate-200 hover:bg-white hover:text-ink-primary dark:hover:border-slate-700 dark:hover:bg-slate-800'
                  )}
                >
                  {entry}
                </button>
              )
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={effectivePage >= effectiveTotalPages}
              onClick={() => handlePageSelect(effectivePage + 1)}
              aria-label={isAr ? 'الصفحة التالية' : 'Next page'}
            >
              <span className="hidden sm:inline">{isAr ? 'التالي' : 'Next'}</span>
              <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
