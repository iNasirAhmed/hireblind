import type { ReactNode } from 'react';
import { useInView } from '@/lib/motion';
import { cn } from '@/lib/utils';

/** Content that rises into place the first time it scrolls into view. */
export function Appear({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.15);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn('transition-[opacity,transform] duration-700 ease-out', !inView && 'translate-y-4 opacity-0', className)}
    >
      {children}
    </div>
  );
}
