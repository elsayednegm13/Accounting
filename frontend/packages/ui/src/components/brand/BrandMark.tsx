import * as React from 'react';
import { cn } from '../../lib/cn';

export type BrandMarkSize = 'sm' | 'md' | 'lg' | 'xl';
export type BrandMarkVariant = 'default' | 'admin' | 'pos';

export interface BrandMarkProps {
  logoUrl?: string | null;
  name?: string;
  size?: BrandMarkSize;
  variant?: BrandMarkVariant;
  className?: string;
}

const SIZE_CLASSES: Record<BrandMarkSize, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-14 w-14 rounded-2xl',
};

const SVG_SIZES: Record<BrandMarkSize, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
  xl: 'h-7 w-7',
};

const FALLBACK_GRADIENTS: Record<BrandMarkVariant, string> = {
  default: 'linear-gradient(135deg, var(--brand-primary, #0F766E), var(--brand-secondary, #0284C7))',
  admin: 'linear-gradient(135deg, #0F766E, #1D4ED8)',
  pos: 'linear-gradient(135deg, #059669, #0284C7)',
};

/**
 * Guaranteed high-contrast executive BrandMark.
 * Renders an uploaded company logo inside a crisp framed tile, or falls back to a geometric
 * FinTech SVG emblem over an inline CSS gradient so it never collapses to white-on-white.
 */
export function BrandMark({
  logoUrl,
  name = 'Accounting',
  size = 'md',
  variant = 'default',
  className,
}: BrandMarkProps): React.JSX.Element {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  if (logoUrl && !imgFailed) {
    return (
      <div
        data-testid="brand-mark-logo"
        className={cn(
          'relative flex shrink-0 items-center justify-center overflow-hidden border border-slate-200/90 bg-white p-1 shadow-sm dark:border-white/15 dark:bg-slate-900',
          SIZE_CLASSES[size],
          className
        )}
      >
        <img
          src={logoUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      data-testid="brand-mark-emblem"
      aria-label={name}
      style={{ background: FALLBACK_GRADIENTS[variant] }}
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden text-white shadow-md ring-1 ring-white/25',
        SIZE_CLASSES[size],
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 25% 20%, rgba(255,255,255,0.32), transparent 60%)',
        }}
      />
      {variant === 'admin' ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('relative z-10', SVG_SIZES[size])}
        >
          <path
            d="M12 2.75L4.75 5.75V11.2C4.75 16.05 7.82 20.44 12 21.75C16.18 20.44 19.25 16.05 19.25 11.2V5.75L12 2.75Z"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M9.25 12.1L11.15 14L15 10.1"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : variant === 'pos' ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('relative z-10', SVG_SIZES[size])}
        >
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="11.5"
            rx="2.5"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <path
            d="M8 20H16M12 16V20"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M7.5 9.5H11.5M14.5 9.5H16.5M7.5 12.5H16.5"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={cn('relative z-10', SVG_SIZES[size])}
        >
          <path
            d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M4 7.5L12 12L20 7.5M12 12V21"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
        </svg>
      )}
    </div>
  );
}
