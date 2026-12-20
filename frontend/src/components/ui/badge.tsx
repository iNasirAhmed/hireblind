import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, string> = {
  neutral: 'border-border bg-muted text-muted-foreground',
  brand: 'border-brand/20 bg-brand-subtle text-brand',
  success: 'border-success/20 bg-success-subtle text-success',
  warning: 'border-warning/25 bg-warning-subtle text-warning',
  danger: 'border-danger/20 bg-danger-subtle text-danger',
};

/** A small status label. Tone carries meaning; the text always states it too. */
export function Badge({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] w-fit items-center gap-1 whitespace-nowrap rounded-full border px-2 font-sans text-xs font-medium tracking-normal [&_svg]:size-3',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
