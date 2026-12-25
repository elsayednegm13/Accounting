import * as React from 'react';
import { AlertTriangle, LogOut, RefreshCw, RotateCcw } from 'lucide-react';

export interface ErrorBoundaryFallbackContext {
  error: Error;
  reset: () => void;
}

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  direction?: 'rtl' | 'ltr';
  titleAr?: string;
  titleEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  onReset?: () => void;
  onLogout?: () => void | Promise<void>;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
  fallback?: React.ReactNode | ((ctx: ErrorBoundaryFallbackContext) => React.ReactNode);
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

function detectDirection(explicit?: 'rtl' | 'ltr'): 'rtl' | 'ltr' {
  if (explicit === 'rtl' || explicit === 'ltr') {
    return explicit;
  }
  if (typeof document !== 'undefined' && document.documentElement?.dir === 'ltr') {
    return 'ltr';
  }
  return 'rtl';
}

/**
 * Resilient bilingual (AR/EN) React ErrorBoundary that prevents blank white screens
 * on uncaught render/lifecycle exceptions and offers safe recovery actions.
 * Uses pure HTML elements (no Radix primitives) so the fallback itself cannot fail.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[AccountingUI ErrorBoundary]', error, errorInfo);
    }
    this.props.onError?.(error, errorInfo);
  }

  private readonly handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  private readonly handleReload = (): void => {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  };

  private readonly handleLogout = (): void => {
    this.setState({ hasError: false, error: null });
    void this.props.onLogout?.();
  };

  override render(): React.ReactNode {
    const { hasError, error } = this.state;
    if (!hasError || !error) {
      return this.props.children;
    }

    if (typeof this.props.fallback === 'function') {
      return this.props.fallback({ error, reset: this.handleReset });
    }
    if (this.props.fallback !== undefined) {
      return this.props.fallback;
    }

    const dir = detectDirection(this.props.direction);
    const isAr = dir === 'rtl';

    const title = isAr
      ? (this.props.titleAr ?? 'حدث خطأ غير متوقع أثناء عرض الصفحة')
      : (this.props.titleEn ?? 'Something went wrong while rendering this page');

    const description = isAr
      ? (this.props.descriptionAr ??
          'تم إيقاف عرض الشاشة لحماية بياناتك ومنع الشاشة الفارغة. يمكنك إعادة المحاولة أو تحديث الصفحة أو تسجيل الخروج.')
      : (this.props.descriptionEn ??
          'Rendering was safely interrupted to prevent a blank screen. You can retry, reload the page, or sign out.');

    return (
      <div
        dir={dir}
        role="alert"
        data-testid="ui-error-boundary"
        className="flex min-h-screen w-full items-center justify-center bg-surface-canvas p-4 text-ink-primary"
      >
        <div className="w-full max-w-lg rounded-brand border border-edge-subtle bg-surface-card p-6 shadow-md">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-brand bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 text-start">
              <h1 className="text-base font-bold text-ink-primary">{title}</h1>
              <p className="mt-1 text-sm text-ink-secondary">{description}</p>
            </div>
          </div>

          <details className="mt-4 rounded-brand border border-edge-subtle bg-surface-muted/60 p-3 text-start">
            <summary className="cursor-pointer text-xs font-semibold text-ink-secondary">
              {isAr ? 'تفاصيل الخطأ التقنية' : 'Technical error details'}
            </summary>
            <pre
              dir="ltr"
              data-testid="ui-error-boundary-message"
              className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-red-700 dark:text-red-300"
            >
              {error.message || String(error)}
            </pre>
          </details>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-brand bg-brand-primary px-4 text-sm font-medium text-brand-primary-foreground transition-colors hover:bg-brand-primary-hover cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isAr ? 'إعادة المحاولة' : 'Try Again'}</span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-brand border border-edge-strong bg-surface-card px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-muted cursor-pointer"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isAr ? 'تحديث الصفحة' : 'Reload Page'}</span>
            </button>

            {this.props.onLogout && (
              <button
                type="button"
                onClick={this.handleLogout}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-brand border border-red-300 bg-transparent px-4 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
