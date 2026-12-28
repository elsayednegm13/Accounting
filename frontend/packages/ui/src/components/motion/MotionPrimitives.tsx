import * as React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '../../lib/cn';

export interface PageTransitionProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
}

/**
 * Subtle, fast page entrance transition respecting `prefers-reduced-motion`.
 */
export function PageTransition({
  children,
  className,
  ...props
}: PageTransitionProps): React.JSX.Element {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn('w-full', className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerGridProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  staggerDelay?: number;
}

/**
 * Staggered entrance container for KPI cards and dashboard grid sections.
 */
export function StaggerGrid({
  children,
  staggerDelay = 0.045,
  className,
  ...props
}: StaggerGridProps): React.JSX.Element {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : 'hidden'}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: prefersReduced ? 0 : staggerDelay,
          },
        },
      }}
      className={cn('grid', className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export interface AnimatedCardProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  hoverLift?: boolean;
}

/**
 * Animated card wrapper pairing smoothly with StaggerGrid or standalone entrance.
 */
export function AnimatedCard({
  children,
  hoverLift = false,
  className,
  ...props
}: AnimatedCardProps): React.JSX.Element {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: prefersReduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      whileHover={hoverLift && !prefersReduced ? { y: -1 } : undefined}
      transition={{ duration: 0.16 }}
      className={cn('min-w-0', className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}
