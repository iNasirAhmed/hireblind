import { Badge } from './badge';
import { cn } from '@/lib/utils';
import { STAGES, initialsFrom, scoreTone, stageKey } from '@/lib/display';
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
