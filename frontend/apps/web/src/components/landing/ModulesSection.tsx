'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Boxes, Calculator, Grid2X2, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import type { ModuleListContent, WebLocale } from '../../lib/public-site';

export interface ModulesSectionProps {
  locale: WebLocale;
  modules: ModuleListContent;
}

const MODULE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  accounting_core: Calculator,
  pos_retail: ShoppingBag,
  pos_fnb: UtensilsCrossed,
  inventory: Boxes,
};

export function ModulesSection({
  locale,
  modules,
}: ModulesSectionProps): React.JSX.Element | null {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const items = modules.items ?? [];

  if (items.length === 0) {
    return null;
  }

  return (
    <motion.section
      id="modules"
      data-testid="section-modules"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-primary-soft px-3.5 py-1 text-xs font-semibold text-brand-primary-soft-foreground">
          <Grid2X2 className="h-3.5 w-3.5" />
          <span>{isAr ? 'وحدات أعمال مترابطة' : 'Connected Business Modules'}</span>
        </span>
        <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
          {modules.title ||
            (isAr
              ? 'وحدات مترابطة تنمو مع توسّع نشاطك التجاري'
              : 'Connected Modules That Scale with Your Business')}
        </h2>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((mod) => {
          const Icon = MODULE_ICONS[mod.key] ?? Grid2X2;
          return (
            <div
              key={mod.key}
              data-testid={`module-card-${mod.key}`}
              className="flex flex-col rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-xs transition-all hover:border-brand-primary/40 hover:shadow-md"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-primary-soft text-brand-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-extrabold text-ink-primary">{mod.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-secondary">
                {mod.description}
              </p>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
