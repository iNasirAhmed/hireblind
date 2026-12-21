import { Badge } from './badge';
import { cn } from '@/lib/utils';
import { STAGES, candidateAlias, formatDateTime, formatRelativeDay, initialsFrom, scoreTone, stageKey } from '@/lib/display';
import type { Submission } from '@/lib/types';

/** Initials for people; a neutral "hidden" mark for candidates whose identity is masked. */
export function Avatar({ name, hidden = false, size = 'md' }: { name?: string | null; hidden?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'size-7 text-xs', md: 'size-8 text-xs', lg: 'size-11 text-sm' };
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-medium text-muted-foreground', hidden ? 'bg-border' : 'bg-muted', sizes[size])}
      aria-hidden
    >
      {hidden ? <span className="h-[22%] w-[72%] rounded-full bg-foreground" /> : initialsFrom(name)}
    </span>
  );
}

/** Match score as a number with a proportional bar. Unscored candidates say so; they never show 0. */
export function Score({ value, className }: { value?: number | null; className?: string }) {
  if (value == null) {
    return <span className={cn('text-sm text-muted-foreground', className)}>Not scored</span>;
  }
  const rounded = Math.round(value);
  const bar = { success: 'bg-success', brand: 'bg-brand', warning: 'bg-warning', neutral: 'bg-muted-foreground/50', danger: 'bg-danger' }[scoreTone(value)];
  return (
    <span className={cn('inline-flex items-center gap-2', className)} title={`Match score ${rounded} out of 100`}>
      <span className="tabular w-7 text-right text-sm font-medium text-foreground">{rounded}</span>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className={cn('block h-full origin-left animate-grow rounded-full', bar)} style={{ width: `${Math.max(0, Math.min(100, rounded))}%` }} />
      </span>
    </span>
  );
}

export function StageBadge({ submission }: { submission: Pick<Submission, 'pipelineStage' | 'shortlistTier'> }) {
  const stage = STAGES[stageKey(submission)];
  return <Badge tone={stage.tone}>{stage.label}</Badge>;
}

/**
 * A hidden candidate's reference. Every one begins with the same word, so the word is quiet
 * and the code, the part that tells candidates apart, carries the weight.
 */
export function Reference({
  submission,
  className,
  compact = false,
}: {
  submission: Pick<Submission, 'id' | 'candidateLabel'>;
  className?: string;
  /** Show the code alone, for narrow places where every item is plainly a candidate. */
  compact?: boolean;
}) {
  const alias = candidateAlias(submission);
  const split = alias.lastIndexOf(' ');
  if (split < 0) return <span className={cn('font-medium', className)}>{alias}</span>;
  if (compact) {
    return <span className={cn('tabular whitespace-nowrap font-medium tracking-wide text-foreground', className)} title={alias}>{alias.slice(split + 1)}</span>;
  }
  return (
    <span className={cn('whitespace-nowrap', className)}>
      <span className="font-normal text-muted-foreground">{alias.slice(0, split)} </span>
      <span className="tabular font-medium tracking-wide text-foreground">{alias.slice(split + 1)}</span>
    </span>
  );
}

/** A date worded for scanning ("Yesterday"), with the exact date and time on hover. */
export function RelativeDate({ value, className }: { value?: string | null; className?: string }) {
  return <time dateTime={value ?? undefined} title={formatDateTime(value)} className={className}>{formatRelativeDay(value)}</time>;
}
