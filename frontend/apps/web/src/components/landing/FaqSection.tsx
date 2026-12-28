'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import type { FaqListContent, WebLocale } from '../../lib/public-site';

export interface FaqSectionProps {
  locale: WebLocale;
  faq: FaqListContent;
}

export function FaqSection({ locale, faq }: FaqSectionProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number>(0);

  return (
    <motion.section
      id="faq"
      data-testid="section-faq"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="border-t border-edge-subtle/80 bg-surface-muted/40 py-20"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
            {faq.title || (isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions')}
          </h2>
        </div>

        <div className="mt-10 space-y-3">
          {(faq.items ?? []).map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.question}
                className="overflow-hidden rounded-2xl border border-edge-subtle bg-surface-card text-start shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-sm font-bold text-ink-primary transition-colors hover:bg-surface-muted/50 cursor-pointer sm:text-base"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-brand-primary' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-edge-subtle px-5 py-4 text-sm leading-relaxed text-ink-secondary">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}
