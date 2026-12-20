import { cn } from '@/lib/utils';

/**
 * The HireBlind mark: a person, and a bar across where their face would be. It is one figure
 * from the product illustration, and the same drawing is used for the favicon. Pointing at
 * the wordmark sends the bar across the circle once (see index.css).
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-7 shrink-0', className)} role="img" aria-label="HireBlind">
      <circle cx="32" cy="32" r="23" fill="#4A56D6" />
      <rect x="2" y="24" width="60" height="16" rx="8" className="hb-mark-bar fill-foreground" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('hb-wordmark inline-flex items-center gap-2 text-md font-semibold tracking-tight', className)}>
      <BrandMark />
      HireBlind
    </span>
  );
}
