import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export type SheetSide = 'start' | 'end' | 'top' | 'bottom';
export type SheetSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

const SHEET_SIDE_BASE: Record<SheetSide, string> = {
  end: 'inset-y-0 end-0 h-full w-full border-s',
  start: 'inset-y-0 start-0 h-full w-full border-e',
  top: 'inset-x-0 top-0 max-h-[88vh] w-full border-b',
  bottom: 'inset-x-0 bottom-0 max-h-[88vh] w-full border-t',
};

const SHEET_HORIZONTAL_SIZES: Record<SheetSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-xl',
  xl: 'sm:max-w-3xl',
  '2xl': 'sm:w-[90vw] lg:w-[80vw] sm:max-w-5xl',
  full: 'sm:w-[95vw] sm:max-w-[95vw]',
};

export interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  side?: SheetSide;
  size?: SheetSize;
}

/**
 * RTL/LTR-aware Drawer enforcing the Zero Flex-Scroll Breakage rule:
 * flex flex-col h-full overflow-hidden with shrink-0 header/footer and min-h-0 flex-1 overflow-y-auto body.
 */
export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ side = 'end', size = 'md', className, children, ...props }, ref) => {
  const isHorizontal = side === 'start' || side === 'end';
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs transition-opacity" />
      <DialogPrimitive.Content
        ref={ref}
        data-sheet-size={size}
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden border-slate-200/90 bg-[var(--ui-surface)] text-ink-primary shadow-2xl focus:outline-none dark:border-slate-800',
          SHEET_SIDE_BASE[side],
          isHorizontal && SHEET_HORIZONTAL_SIZES[size],
          className
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute end-5 top-5 inline-flex h-8 w-8 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-brand-primary dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});
SheetContent.displayName = 'SheetContent';

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col gap-1 border-b border-slate-100 bg-[var(--ui-surface)] px-6 py-5 pe-14 text-start dark:border-slate-800',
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
    className={cn('text-lg font-bold tracking-tight text-ink-primary text-start', className)}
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
    className={cn('text-xs leading-relaxed text-ink-secondary text-start', className)}
    {...props}
  />
));
SheetDescription.displayName = 'SheetDescription';

export function SheetBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      data-slot="sheet-body"
      className={cn('min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5', className)}
      {...props}
    />
  );
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/50',
        className
      )}
      {...props}
    />
  );
}
