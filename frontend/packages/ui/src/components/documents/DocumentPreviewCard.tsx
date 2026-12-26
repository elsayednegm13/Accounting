import * as React from 'react';
import { cn } from '../../lib/cn';

export interface DocumentPreviewCardProps {
  header?: React.ReactNode;
  statusRibbon?: React.ReactNode;
  actions?: React.ReactNode;
  statButtons?: React.ReactNode;
  complianceSection?: React.ReactNode;
  itemsSection?: React.ReactNode;
  totalsSection?: React.ReactNode;
  footerSection?: React.ReactNode;
  className?: string;
}

/**
 * Flagship formal document viewer layout for Tax Invoices, Quotes, and Expenses.
 * Cleanly separates header, lifecycle ribbon, actions, smart stats, compliance card,
 * spacious items table, financial summary card, and follow-up timeline.
 */
export function DocumentPreviewCard({
  header,
  statusRibbon,
  actions,
  statButtons,
  complianceSection,
  itemsSection,
  totalsSection,
  footerSection,
  className,
}: DocumentPreviewCardProps): React.JSX.Element {
  return (
    <div
      data-testid="document-preview-card"
      className={cn('flex flex-col gap-6', className)}
    >
      {(header !== undefined || statusRibbon !== undefined || actions !== undefined) && (
        <div className="flex flex-col gap-4 rounded-xl border border-edge-subtle/90 bg-surface-card p-5 shadow-[var(--shadow-card)]">
          {header}
          {statusRibbon}
          {actions !== undefined && (
            <div className="flex flex-wrap items-center gap-2 border-t border-edge-subtle/70 pt-3.5">
              {actions}
            </div>
          )}
        </div>
      )}

      {statButtons}

      {complianceSection}

      {(itemsSection !== undefined || totalsSection !== undefined) && (
        <div className="flex flex-col gap-5 rounded-xl border border-edge-subtle/90 bg-surface-card p-5 shadow-[var(--shadow-card)]">
          {itemsSection}
          {totalsSection}
        </div>
      )}

      {footerSection}
    </div>
  );
}
