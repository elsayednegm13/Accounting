import * as React from 'react';
import { Check, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';
import { cn } from '../../lib/cn';

export interface SmartSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  keywords?: string;
  disabled?: boolean;
}

export interface SmartSelectProps {
  options: ReadonlyArray<SmartSelectOption>;
  value?: string | null;
  onChange: (value: string | null, option: SmartSelectOption | null) => void;
  onQuickCreate?: (query: string) => void | Promise<void>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  quickCreateLabel?: (query: string) => string;
  clearable?: boolean;
  disabled?: boolean;
  loading?: boolean;
  error?: boolean;
  id?: string;
  'aria-label'?: string;
  className?: string;
}

/**
 * Odoo-style instant relational combobox supporting full keyboard navigation
 * (ArrowUp/ArrowDown/Enter/Escape) and inline "+ Quick Create" without leaving the screen.
 */
export function SmartSelect({
  options,
  value,
  onChange,
  onQuickCreate,
  placeholder = 'Select or search...',
  searchPlaceholder,
  emptyText = 'No matching records',
  quickCreateLabel = (q) => `+ Quick Create "${q}"`,
  clearable = true,
  disabled = false,
  loading = false,
  error = false,
  id,
  'aria-label': ariaLabel,
  className,
}: SmartSelectProps): React.JSX.Element {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = React.useId();

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);

  const filteredOptions = React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return [...options];
    }
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.subtitle ?? ''} ${opt.keywords ?? ''}`.toLowerCase();
      return hay.includes(trimmed);
    });
  }, [options, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = React.useMemo(
    () => options.some((opt) => opt.label.trim().toLowerCase() === trimmedQuery.toLowerCase()),
    [options, trimmedQuery]
  );

  const showQuickCreate = Boolean(onQuickCreate && trimmedQuery.length > 0 && !hasExactMatch);
  const totalNavigableCount = filteredOptions.length + (showQuickCreate ? 1 : 0);

  React.useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open]);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const selectOption = (opt: SmartSelectOption): void => {
    if (opt.disabled) {
      return;
    }
    onChange(opt.value, opt);
    setOpen(false);
    setQuery('');
  };

  const triggerQuickCreate = (): void => {
    if (!onQuickCreate || trimmedQuery.length === 0) {
      return;
    }
    const createdQuery = trimmedQuery;
    setOpen(false);
    setQuery('');
    void onQuickCreate(createdQuery);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (disabled) {
      return;
    }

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
      if (highlightedIndex < filteredOptions.length) {
        const target = filteredOptions[highlightedIndex];
        if (target) {
          selectOption(target);
        }
      } else if (showQuickCreate) {
        triggerQuickCreate();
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

  const inputValue = open ? query : selectedOption?.label ?? '';
  const activeOptionId =
    open && totalNavigableCount > 0
      ? highlightedIndex < filteredOptions.length
        ? `${listboxId}-opt-${highlightedIndex}`
        : `${listboxId}-quick-create`
      : undefined;

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <div
        className={cn(
          'flex h-9 w-full items-center rounded-brand border bg-surface-card text-sm text-ink-primary transition-colors',
          'focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-brand-primary',
          error ? 'border-red-500' : 'border-edge-strong',
          disabled && 'cursor-not-allowed bg-surface-muted opacity-60'
        )}
      >
        <span className="flex shrink-0 items-center ps-2.5 text-ink-muted">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        </span>

        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-label={ariaLabel ?? placeholder}
          disabled={disabled}
          value={inputValue}
          placeholder={open ? (searchPlaceholder ?? placeholder) : placeholder}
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
          className="h-full w-full min-w-0 bg-transparent px-2 text-start text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
        />

        <div className="flex shrink-0 items-center gap-0.5 pe-1.5">
          {clearable && selectedOption && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Clear selection"
              onClick={() => {
                onChange(null, null);
                setQuery('');
                inputRef.current?.focus();
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:bg-surface-muted hover:text-ink-primary cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="Toggle options"
            onClick={() => {
              if (!disabled) {
                setOpen((prev) => !prev);
                inputRef.current?.focus();
              }
            }}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:text-ink-primary cursor-pointer"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
          </button>
        </div>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute start-0 end-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-brand border border-edge-subtle bg-surface-elevated p-1 shadow-lg"
        >
          {filteredOptions.length === 0 && !showQuickCreate ? (
            <div className="px-3 py-4 text-center text-xs text-ink-muted">{emptyText}</div>
          ) : (
            <>
              {filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectOption(opt);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-[calc(var(--radius)-2px)] px-2.5 py-2 text-start text-sm transition-colors cursor-pointer',
                      isHighlighted && 'bg-surface-muted',
                      isSelected && 'font-medium text-brand-primary',
                      opt.disabled && 'cursor-not-allowed opacity-50'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.subtitle && (
                        <div className="truncate text-xs text-ink-muted">{opt.subtitle}</div>
                      )}
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-brand-primary" />}
                  </button>
                );
              })}

              {showQuickCreate && (
                <button
                  id={`${listboxId}-quick-create`}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseEnter={() => setHighlightedIndex(filteredOptions.length)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    triggerQuickCreate();
                  }}
                  className={cn(
                    'mt-1 flex w-full items-center gap-2 rounded-[calc(var(--radius)-2px)] border-t border-edge-subtle px-2.5 py-2 text-start text-sm font-medium text-brand-primary transition-colors cursor-pointer',
                    highlightedIndex === filteredOptions.length
                      ? 'bg-brand-primary-soft text-brand-primary-soft-foreground'
                      : 'hover:bg-brand-primary-soft/60'
                  )}
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span className="truncate">{quickCreateLabel(trimmedQuery)}</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
