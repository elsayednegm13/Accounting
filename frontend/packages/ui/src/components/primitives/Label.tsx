import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { cn } from '../../lib/cn';

export interface LabelProps extends React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> {
  required?: boolean;
}

export const Label = React.forwardRef<React.ComponentRef<typeof LabelPrimitive.Root>, LabelProps>(
  ({ className, required, children, ...props }, ref) => (
    <LabelPrimitive.Root
      ref={ref}
      className={cn(
        'block text-xs font-medium text-ink-primary text-start select-none',
        className
      )}
      {...props}
    >
      {children}
      {required && (
        <span className="ms-1 text-red-600 dark:text-red-400" aria-hidden="true">
          *
        </span>
      )}
    </LabelPrimitive.Root>
  )
);

Label.displayName = 'Label';
