import * as React from 'react';
import { Check, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useOptionalAccountingUi } from '../../providers/AccountingUiProvider';

export interface SmartComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  subtitle?: string;
  badge?: string;
  meta?: React.ReactNode;
  keywords?: string;
  disabled?: boolean;
}

export interface SmartComboboxProps {
  options?: ReadonlyArray<SmartComboboxOption>;
  onSearch?: (query: string) => Promise<ReadonlyArray<SmartComboboxOption>>;
  debounceMs?: number;
  value?: string | null;
  selectedOption?: SmartComboboxOption | null;
  onChange: (value: string, option: SmartComboboxOption | null) => void;
  onQuickCreate?: (query: string) => void | Promise<void>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  quickCreateLabel?: (query: string) => string;
  clearable?: boolean;
  disabled?: boolean;
  loading?: boolean;
  error?: boolean;
  size?: 'sm' | 'md';
  id?: string;
  name?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'data-testid'?: string;
  className?: string;
}

/**
 * Odoo-style relational SmartCombobox supporting instant local filtering AND debounced async server
 * search (`onSearch`), rich option rows (`sublabel`, `badge`, `meta`), full keyboard navigation
 * (ArrowDown/ArrowUp/Enter/Escape/Home/End), clear button, and optional "+ Quick Create".
 */
export function SmartCombobox({
  options = [],
  onSearch,
  debounceMs = 250,
  value,
  selectedOption: externalSelectedOption,
  onChange,
  onQuickCreate,
  placeholder,
  searchPlaceholder,
  emptyText,
  quickCreateLabel,
  clearable = true,
  disabled = false,
  loading: externalLoading = false,
  error = false,
  size = 'md',
  id,
  name,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'data-testid': dataTestId,
  className,
}: SmartComboboxProps): React.JSX.Element {
  const ui = useOptionalAccountingUi();
  const isAr = ui ? ui.direction === 'rtl' : true;

  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = React.useId();
  const searchSeqRef = React.useRef(0);
  const onSearchRef = React.useRef(onSearch);
  onSearchRef.current = onSearch;

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [asyncOptions, setAsyncOptions] = React.useState<ReadonlyArray<SmartComboboxOption> | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [lastSelectedCache, setLastSelectedCache] = React.useState<SmartComboboxOption | null>(null);

  const normalizedValue = value ?? '';

  const resolvedSelectedOption = React.useMemo(() => {
    if (!normalizedValue) return null;
    return (
      options.find((opt) => opt.value === normalizedValue) ??
      asyncOptions?.find((opt) => opt.value === normalizedValue) ??
      (externalSelectedOption?.value === normalizedValue ? externalSelectedOption : null) ??
      (lastSelectedCache?.value === normalizedValue ? lastSelectedCache : null) ??
      null
    );
  }, [asyncOptions, externalSelectedOption, lastSelectedCache, normalizedValue, options]);

  // Debounced async server search with sequence guard against stale out-of-order responses
  React.useEffect(() => {
    if (!open || !onSearchRef.current) {
      return;
    }

    const trimmed = query.trim();
    if (trimmed === '' && options.length > 0) {
      setAsyncOptions(null);
      setSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearching(true);

    const timer = window.setTimeout(() => {
      const fn = onSearchRef.current;
      if (!fn) return;
      void fn(trimmed)
        .then((res) => {
          if (searchSeqRef.current === seq) {
            setAsyncOptions(res);
          }
        })
        .catch(() => {
          if (searchSeqRef.current === seq) {
            setAsyncOptions([]);
          }
        })
        .finally(() => {
          if (searchSeqRef.current === seq) {
            setSearching(false);
          }
        });
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [debounceMs, open, options.length, query]);

  const activeList = React.useMemo<ReadonlyArray<SmartComboboxOption>>(() => {
    if (onSearch && asyncOptions !== null) {
      return asyncOptions;
    }
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return options;
    }
    return options.filter((opt) => {
      const sub = opt.sublabel ?? opt.subtitle ?? '';
      const hay = `${opt.label} ${sub} ${opt.badge ?? ''} ${opt.keywords ?? ''}`.toLowerCase();
      return hay.includes(trimmed);
    });
  }, [asyncOptions, onSearch, options, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = React.useMemo(
    () =>
      activeList.some(
        (opt) => opt.label.trim().toLowerCase() === trimmedQuery.toLowerCase()
      ),
    [activeList, trimmedQuery]
  );

  const showQuickCreate = Boolean(onQuickCreate && trimmedQuery.length > 0 && !hasExactMatch);
  const totalNavigableCount = activeList.length + (showQuickCreate ? 1 : 0);
  const isBusy = externalLoading || searching;

  React.useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open, activeList.length]);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const resolvedPlaceholder =
    placeholder ?? (isAr ? 'اختر أو ابحث...' : 'Select or search...');
  const resolvedEmptyText =
    emptyText ?? (isAr ? 'لا توجد نتائج مطابقة' : 'No matching results');
  const formatQuickCreate =
    quickCreateLabel ??
    ((q: string) => (isAr ? `+ إضافة سريعة "${q}"` : `+ Quick Create "${q}"`));

  const handleSelectOption = (opt: SmartComboboxOption): void => {
    if (opt.disabled) return;
    setLastSelectedCache(opt);
    onChange(opt.value, opt);
    setOpen(false);
    setQuery('');
  };

  const handleTriggerQuickCreate = (): void => {
    if (!onQuickCreate || trimmedQuery.length === 0) return;
    const createdQuery = trimmedQuery;
    setOpen(false);
    setQuery('');
    void onQuickCreate(createdQuery);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (disabled) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalNavigableCount > 0) {
        setHighlightedIndex((prev) => (prev + 1) % totalNavigableCount);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalNavigableCount > 0) {
        setHighlightedIndex((prev) => (prev - 1 + totalNavigableCount) % totalNavigableCount);
      }
      return;
    }

    if (event.key === 'Enter') {
      if (!open) {
        setOpen(true);
        return;
      }
      event.preventDefault();
      if (highlightedIndex < activeList.length) {
        const target = activeList[highlightedIndex];
        if (target) {
          handleSelectOption(target);
        }
      } else if (showQuickCreate) {
        handleTriggerQuickCreate();
      }
      return;
    }

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        setOpen(false);
        setQuery('');
      }
      return;
    }

    if (event.key === 'Home' && open && totalNavigableCount > 0) {
      event.preventDefault();
      setHighlightedIndex(0);
      return;
    }

    if (event.key === 'End' && open && totalNavigableCount > 0) {
      event.preventDefault();
      setHighlightedIndex(totalNavigableCount - 1);
    }
  };

  const inputValue = open ? query : resolvedSelectedOption?.label ?? '';
  const activeOptionId =
    open && totalNavigableCount > 0
      ? highlightedIndex < activeList.length
        ? `${listboxId}-opt-${highlightedIndex}`
        : `${listboxId}-quick-create`
      : undefined;

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {name && <input type="hidden" name={name} value={normalizedValue} />}
      <div
        className={cn(
          'flex w-full items-center rounded-xl border bg-slate-50/70 text-sm text-ink-primary transition-all',
          'hover:border-slate-300/90 focus-within:bg-white focus-within:border-[var(--brand-primary)] focus-within:ring-4 focus-within:ring-[var(--brand-primary)]/10',
          'dark:bg-slate-900/70 dark:hover:border-slate-600 dark:focus-within:bg-slate-900',
          size === 'sm' ? 'h-9 text-xs' : 'h-11',
          error
            ? 'border-rose-500 ring-4 ring-rose-500/10'
            : 'border-slate-200/90 dark:border-slate-700',
          disabled && 'cursor-not-allowed bg-surface-muted opacity-60'
        )}
      >
        <span className="flex shrink-0 items-center ps-3 text-ink-muted">
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin text-brand-primary" />
          ) : (
            <Search className="h-4 w-4" />
          )}
        </span>

        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-label={ariaLabel ?? resolvedPlaceholder}
          aria-labelledby={ariaLabelledBy}
          data-testid={dataTestId}
          disabled={disabled}
          value={inputValue}
          placeholder={open ? (searchPlaceholder ?? resolvedPlaceholder) : resolvedPlaceholder}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) {
              setOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          className="h-full w-full min-w-0 bg-transparent px-2.5 text-start text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
        />

        <div className="flex shrink-0 items-center gap-0.5 pe-2">
          {clearable && normalizedValue && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={isAr ? 'مسح الاختيار' : 'Clear selection'}
              onClick={() => {
                setLastSelectedCache(null);
                onChange('', null);
                setQuery('');
                inputRef.current?.focus();
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-slate-200/70 hover:text-ink-primary dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label={isAr ? 'فتح القائمة' : 'Toggle options'}
            onClick={() => {
              if (!disabled) {
                setOpen((prev) => !prev);
                inputRef.current?.focus();
              }
            }}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition-colors hover:text-ink-primary cursor-pointer"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-150', open && 'rotate-180')} />
          </button>
        </div>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute start-0 top-full z-50 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200/90 bg-[var(--ui-surface)] p-1.5 shadow-xl ring-1 ring-slate-900/5 dark:border-slate-700 dark:ring-white/5"
        >
          {isBusy && activeList.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-3 py-5 text-xs text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-brand-primary" />
              <span>{isAr ? 'جاري البحث...' : 'Searching...'}</span>
            </div>
          ) : activeList.length === 0 && !showQuickCreate ? (
            <div className="px-3 py-5 text-center text-xs text-ink-muted">
              {resolvedEmptyText}
            </div>
          ) : (
            <>
              {activeList.map((opt, idx) => {
                const isSelected = opt.value === normalizedValue;
                const isHighlighted = idx === highlightedIndex;
                const subText = opt.sublabel ?? opt.subtitle;

                return (
                  <button
                    key={opt.value}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectOption(opt)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm transition-colors cursor-pointer',
                      isHighlighted
                        ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary-soft-foreground)]'
                        : 'text-ink-primary hover:bg-slate-100/80 dark:hover:bg-slate-800/70',
                      opt.disabled && 'cursor-not-allowed opacity-50'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{opt.label}</span>
                        {opt.badge && (
                          <span className="inline-flex shrink-0 items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary tabular-nums dark:bg-slate-800">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {subText && (
                        <div className="truncate text-xs text-ink-muted">{subText}</div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {opt.meta !== undefined && (
                        <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                          {opt.meta}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-brand-primary" />
                      )}
                    </div>
                  </button>
                );
              })}

              {showQuickCreate && (
                <button
                  id={`${listboxId}-quick-create`}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseEnter={() => setHighlightedIndex(activeList.length)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleTriggerQuickCreate}
                  className={cn(
                    'mt-1 flex w-full items-center gap-2 rounded-lg border-t border-slate-100 px-2.5 py-2 text-start text-xs font-semibold text-brand-primary transition-colors dark:border-slate-800 cursor-pointer',
                    highlightedIndex === activeList.length
                      ? 'bg-[var(--brand-primary-soft)]'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  )}
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{formatQuickCreate(trimmedQuery)}</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
