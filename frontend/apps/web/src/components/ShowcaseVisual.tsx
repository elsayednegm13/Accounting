'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

export interface ShowcaseVisualProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  aspectClassName?: string;
  priority?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Glass-framed bespoke visual showcase with graceful gradient fallback
 * (guarantees zero broken images in any environment).
 */
export function ShowcaseVisual({
  src,
  alt,
  fallbackTitle,
  fallbackSubtitle,
  aspectClassName = 'aspect-[16/10]',
  priority = false,
  className = '',
  children,
}: ShowcaseVisualProps): React.JSX.Element {
  const [imageFailed, setImageFailed] = React.useState(false);
  const reducedMotion = useReducedMotion();

  React.useEffect(() => {
    setImageFailed(false);
  }, [src]);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`relative overflow-hidden rounded-3xl border border-edge-subtle/80 bg-surface-card p-2 shadow-2xl shadow-slate-900/10 dark:shadow-black/40 ${className}`}
    >
      <div
        className={`relative w-full overflow-hidden rounded-[calc(1.5rem-6px)] bg-gradient-to-br from-brand-primary/15 via-surface-muted to-brand-accent/15 ${aspectClassName}`}
      >
        {!imageFailed ? (
          <img
            src={src}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-primary text-brand-primary-foreground shadow-lg">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="text-lg font-bold text-ink-primary">{fallbackTitle}</p>
            {fallbackSubtitle && (
              <p className="max-w-sm text-sm text-ink-secondary">{fallbackSubtitle}</p>
            )}
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent" />
        {children}
      </div>
    </motion.div>
  );
}
