import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export type SheetSide = 'start' | 'end' | 'top' | 'bottom';

const SHEET_SIDE_CLASSES: Record<SheetSide, string> = {
  end: 'inset-y-0 end-0 h-full w-full max-w-md border-s',
  start: 'inset-y-0 start-0 h-full w-full max-w-md border-e',
  top: 'inset-x-0 top-0 max-h-[85vh] w-full border-b',
  bottom: 'inset-x-0 bottom-0 max-h-[85vh] w-full border-t',
};

export interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  side?: SheetSide;
}

/**
 * RTL/LTR-aware Drawer enforcing the Zero Flex-Scroll Breakage rule:
 * flex flex-col overflow-hidden with shrink-0 header/footer and min-h-0 flex-1 overflow-y-auto body.
 */
export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ side = 'end', className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px]" />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed z-50 flex flex-col overflow-hidden border-edge-subtle bg-surface-card text-ink-primary shadow-xl focus:outline-none',
        SHEET_SIDE_CLASSES[side],
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        aria-label="Close"
        className="absolute end-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-brand text-ink-muted hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-brand-primary cursor-pointer"
      >
        <X className="h-4 w-4" />
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
SheetContent.displayName = 'SheetContent';

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col gap-1 border-b border-edge-subtle px-5 py-4 pe-12 text-start',
        className
      )}
      {...props}
    />
  );
}

export const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-base font-semibold text-ink-primary text-start', className)}
    {...props}
  />
));
SheetTitle.displayName = 'SheetTitle';

export const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-xs text-ink-secondary text-start', className)}
    {...props}
  />
));
SheetDescription.displayName = 'SheetDescription';

export function SheetBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      data-slot="sheet-body"
      className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-4', className)}
      {...props}
    />
  );
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-edge-subtle bg-surface-muted/40 px-5 py-3.5',
        className
      )}
      {...props}
    />
  );
}
