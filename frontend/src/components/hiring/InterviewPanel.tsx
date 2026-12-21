import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, EyeOff, PartyPopper } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/useAction';
import { RECOMMENDATIONS, formatRelativeDay, stageKey } from '@/lib/display';
import type { Campaign, FeedbackList, Recommendation, Submission } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Select, Textarea } from '@/components/ui/input';
import { Avatar } from '@/components/ui/candidate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui/page';
import { cn } from '@/lib/utils';

const CHOICES: Recommendation[] = ['STRONG_YES', 'YES', 'NO', 'STRONG_NO'];

/**
 * Interviews for a shortlisted candidate: which of the job's steps they are at, what each
 * interviewer found, and the outcome. An interviewer does not see colleagues' feedback for a
 * step until they have given their own, so one opinion does not anchor the next.
 */
export function InterviewPanel({
  candidate,
  job,
  mayDecide,
  isAdmin,
}: {
  candidate: Submission;
  job?: Campaign;
  /** Recruiters and above move candidates between steps. */
  mayDecide: boolean;
  isAdmin: boolean;
}) {
  const id = candidate.id;
  const hired = stageKey(candidate) === 'HIRED';
  const steps = [...(job?.pipelineStages ?? [])].sort((a, b) => a.orderIndex - b.orderIndex);
  const currentIndex = steps.findIndex((step) => step.id === candidate.currentStageId);

  const [hireOpen, setHireOpen] = useState(false);
  const [stepId, setStepId] = useState('');
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [strengths, setStrengths] = useState('');
  const [concerns, setConcerns] = useState('');
  // The form is for the step the candidate is at, unless the person picks another.
  const formStepId = stepId || candidate.currentStageId || steps[0]?.id || '';

  const feedback = useQuery<FeedbackList>({
    queryKey: ['submission', id, 'feedback'],
    queryFn: () => api.get(`/submissions/${id}/feedback`).then((res) => res.data),
  });

  const refresh = [['submission', id], ['submissions']];
  const move = useAction<string | null>({
    run: (stageId) => api.put(`/submissions/${id}/interview-stage`, { stageId }),
    failure: 'The candidate could not be moved.',
    invalidate: refresh,
  });
  const hire = useAction({
    run: () => api.post(`/submissions/${id}/hire`),
    success: 'Marked as hired.',
    invalidate: refresh,
    onDone: () => setHireOpen(false),
  });
  const save = useAction({
    run: () => api.put(`/submissions/${id}/feedback`, { stageId: formStepId, recommendation, strengths, concerns }),
    success: 'Feedback saved.',
    invalidate: [['submission', id, 'feedback']],
    onDone: () => {
      setRecommendation(null);
      setStrengths('');
      setConcerns('');
    },
  });

  if (steps.length === 0) {
    return (
      <Card>
        <CardHeader title="Interviews" />
        <CardBody><p className="text-sm text-muted-foreground">This job has no interview steps, so there is nothing to track here.</p></CardBody>
      </Card>
    );
  }

  const items = feedback.data?.items ?? [];
  const mine = items.find((item) => item.mine && item.stageId === formStepId);

  return (
    <Card>
      <CardHeader
        title="Interviews"
        description={hired ? 'This candidate was hired.' : currentIndex < 0 ? 'Not started. Choose the first step when interviews begin.' : `At step ${currentIndex + 1} of ${steps.length}.`}
        actions={isAdmin && !hired && <Button variant="primary" onClick={() => setHireOpen(true)}><PartyPopper /> Mark as hired</Button>}
      />
      <CardBody className="space-y-8">
        {/* The job's steps, in order. Recruiters click one to move the candidate to it. */}
        <ol className="flex flex-wrap gap-x-2 gap-y-3" aria-label="Interview steps">
          {steps.map((step, index) => {
            const done = hired || (currentIndex >= 0 && index < currentIndex);
            const current = !hired && index === currentIndex;
            const marker = (
              <>
                <span
                  className={cn(
                    'tabular flex size-6 shrink-0 items-center justify-center rounded-full text-xs',
                    current ? 'bg-background text-foreground' : done ? 'bg-foreground text-background' : 'border border-input text-muted-foreground',
                  )}
                >
                  {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
                </span>
                {step.name}
              </>
            );
            const shape = cn(
              'flex h-9 items-center gap-2 rounded-full pl-1.5 pr-4 text-sm transition-colors',
              current ? 'bg-foreground font-medium text-background' : done ? 'bg-muted text-foreground' : 'text-muted-foreground',
            );
            return (
              <li key={step.id} aria-current={current ? 'step' : undefined}>
                {mayDecide && !hired ? (
                  <button
                    type="button"
                    disabled={move.isPending}
                    onClick={() => move.mutate(current ? null : step.id)}
                    title={current ? 'Click to mark interviews as not started' : `Move to ${step.name}`}
                    className={cn(shape, !current && 'hover:bg-muted hover:text-foreground')}
                  >
                    {marker}
                  </button>
                ) : (
                  <span className={shape}>{marker}</span>
                )}
              </li>
            );
          })}
        </ol>

        <div className="space-y-4">
          <h3 className="text-sm font-semibold">Feedback</h3>
          {feedback.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : items.length === 0 && !feedback.data?.hiddenCount ? (
            <p className="text-sm text-muted-foreground">No feedback yet.</p>
          ) : (
            <ul className="space-y-5">
              {items.map((item) => {
                const verdict = RECOMMENDATIONS[item.recommendation];
                return (
                  <li key={item.id} className="flex gap-3">
                    <Avatar name={item.authorEmail} size="sm" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{item.mine ? 'You' : item.authorEmail}</span>
                        <span>{item.stageName}</span>
                        <span>{formatRelativeDay(item.updatedAt)}</span>
                        <Badge tone={verdict?.tone}>{verdict?.label ?? item.recommendation}</Badge>
                      </p>
                      {item.strengths && <p className="max-w-prose whitespace-pre-wrap text-sm leading-6"><span className="text-muted-foreground">Strengths. </span>{item.strengths}</p>}
                      {item.concerns && <p className="max-w-prose whitespace-pre-wrap text-sm leading-6"><span className="text-muted-foreground">Concerns. </span>{item.concerns}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!!feedback.data?.hiddenCount && (
            <p className="flex items-center gap-2 rounded-lg bg-background p-3 text-sm text-muted-foreground">
              <EyeOff className="size-4 shrink-0" aria-hidden />
              {feedback.data.hiddenCount === 1 ? 'One colleague has' : `${feedback.data.hiddenCount} colleagues have`} given feedback. You will see it once you have given your own for that step.
            </p>
          )}
        </div>

        <form
          className="space-y-4 border-t pt-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (recommendation) save.mutate();
          }}
        >
          <h3 className="text-sm font-semibold">{mine ? 'Change your feedback' : 'Give your feedback'}</h3>
          <Field label="Interview step" htmlFor="feedback-step" className="max-w-xs">
            <Select id="feedback-step" value={formStepId} onChange={(event) => setStepId(event.target.value)}>
              {steps.map((step) => <option key={step.id} value={step.id}>{step.name}</option>)}
            </Select>
          </Field>
          <div className="space-y-1.5">
            <p id="feedback-verdict" className="text-sm font-medium">Would you move this candidate forward?</p>
            <div role="radiogroup" aria-labelledby="feedback-verdict" className="flex flex-wrap gap-1.5">
              {CHOICES.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={recommendation === choice}
                  onClick={() => setRecommendation(choice)}
                  className={cn(
                    'h-8 rounded-full border px-3.5 text-sm transition-colors',
                    recommendation === choice ? 'border-foreground bg-foreground font-medium text-background' : 'border-input hover:bg-muted',
                  )}
                >
                  {RECOMMENDATIONS[choice].label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Strengths" htmlFor="feedback-strengths">
              <Textarea id="feedback-strengths" value={strengths} onChange={(event) => setStrengths(event.target.value)} maxLength={5000} placeholder="What stood out" />
            </Field>
            <Field label="Concerns" htmlFor="feedback-concerns">
              <Textarea id="feedback-concerns" value={concerns} onChange={(event) => setConcerns(event.target.value)} maxLength={5000} placeholder="What gave you pause" />
            </Field>
          </div>
          <Button type="submit" loading={save.isPending} disabled={!recommendation}>{mine ? 'Replace my feedback' : 'Save feedback'}</Button>
        </form>
      </CardBody>

      <Dialog open={hireOpen} onOpenChange={setHireOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark this candidate as hired?</DialogTitle>
            <DialogDescription>This records the outcome and ends the process for them. It is written to the audit log.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setHireOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={hire.isPending} onClick={() => hire.mutate()}>Mark as hired</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
