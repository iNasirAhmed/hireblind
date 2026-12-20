import { cn } from '@/lib/utils';

/** The HireBlind mark: the same "H" used for the favicon. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-7 shrink-0', className)} role="img" aria-label="HireBlind">
      <rect width="64" height="64" rx="14" className="fill-foreground" />
      <path className="fill-background" d="M18 16h8v12h12V16h8v32h-8V35H26v13h-8z" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-md font-semibold tracking-tight', className)}>
      <BrandMark />
      HireBlind
    </span>
  );
}
