import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAction } from '@/lib/useAction';
import { candidateRoute, stageKey } from '@/lib/display';
import type { Campaign, Submission } from '@/lib/types';
import { Reference, Score } from '@/components/ui/candidate';
import { Card, EmptyState } from '@/components/ui/page';
import { cn } from '@/lib/utils';

/** A column on the board: one of the job's steps, or the time before the first one. */
interface Column {
  id: string | null;
  name: string;
  hint: string;
}

/**
 * Where each shortlisted candidate is in the job's interview steps. Recruiters drag a card to
 * another step to move the candidate; opening a card shows the feedback gathered so far.
 */
export function InterviewBoard({ job, candidates, mayDecide }: { job: Campaign; candidates: Submission[]; mayDecide: boolean }) {
  const [dragging, setDragging] = useState<Submission | null>(null);
  const move = useAction<{ id: string; stageId: string | null }>({
    run: ({ id, stageId }) => api.put(`/submissions/${id}/interview-stage`, { stageId }),
    failure: 'The candidate could not be moved.',
    invalidate: [['submissions']],
  });

  const steps = [...job.pipelineStages].sort((a, b) => a.orderIndex - b.orderIndex);
  const shortlisted = candidates.filter((candidate) => stageKey(candidate) === 'PRIMARY');
  const hired = candidates.filter((candidate) => stageKey(candidate) === 'HIRED');

  if (steps.length === 0) {
    return <Card><EmptyState title="No interview steps" description="This job was created without interview steps, so there is nothing to track here." /></Card>;
  }
  if (shortlisted.length === 0 && hired.length === 0) {
    return <Card><EmptyState title="Nobody to interview yet" description="Candidates appear here once they are on the shortlist." /></Card>;
  }

  const columns: Column[] = [
    { id: null, name: 'Not started', hint: 'Shortlisted, interviews not begun' },
    ...steps.map((step, index) => ({ id: step.id, name: step.name, hint: `Step ${index + 1} of ${steps.length}` })),
  ];
  const inColumn = (column: Column) =>
    shortlisted.filter((candidate) => (candidate.currentStageId ?? null) === column.id || (column.id === null && !steps.some((step) => step.id === candidate.currentStageId)));

  return (
    <div className="space-y-4">
      {mayDecide && <p className="text-sm text-muted-foreground">Drag a candidate to another step to move them. Open a candidate to read or give interview feedback.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((column) => {
          const cards = inColumn(column);
          const accepts = !!dragging && mayDecide && (dragging.currentStageId ?? null) !== column.id;
          return (
            <section
              key={column.id ?? 'none'}
              aria-label={column.name}
              onDragOver={(event) => {
                if (!accepts) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (accepts && dragging) move.mutate({ id: dragging.id, stageId: column.id });
                setDragging(null);
              }}
              className={cn('flex min-h-[180px] flex-col rounded-lg bg-background transition-shadow', accepts && 'ring-2 ring-inset ring-foreground/40')}
            >
              <header className="px-3 pb-1 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm">{column.name}</h3>
                  <span className="tabular text-xs text-muted-foreground">{cards.length}</span>
                </div>
                <p className="text-xs text-muted-foreground">{column.hint}</p>
              </header>
              <ul className="flex-1 space-y-2 p-2">
                {cards.length === 0 && <li className="px-2 py-6 text-center text-xs text-muted-foreground">{accepts ? 'Drop here' : 'No candidates'}</li>}
                {cards.map((candidate) => (
                  <li key={candidate.id}>
                    <Link
                      to={candidateRoute(candidate.id)}
                      draggable={mayDecide}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', candidate.candidateLabel);
                        setDragging(candidate);
                      }}
                      onDragEnd={() => setDragging(null)}
                      className={cn(
                        'block rounded-md border bg-card p-2.5 hover:border-foreground/30',
                        mayDecide && 'cursor-grab active:cursor-grabbing',
                        dragging?.id === candidate.id && 'opacity-40',
                      )}
                    >
                      <span className="block truncate text-sm"><Reference submission={candidate} compact /></span>
                      <Score value={candidate.matchScore} className="mt-1.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {hired.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Hired:{' '}
          {hired.map((candidate, index) => (
            <span key={candidate.id}>
              {index > 0 && ', '}
              <Link to={candidateRoute(candidate.id)} className="hover:underline"><Reference submission={candidate} /></Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
