import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useCampaigns, useSubmissionStats } from '@/lib/queries';
import { jobRoute } from '@/lib/display';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Step {
  title: string;
  body: string;
  done: boolean;
  action?: { label: string; to: string };
}

/**
 * First-run checklist for a new workspace. Every step is read from real data, so it ticks
 * itself off as the work is done and disappears once nothing is left. Shown to owners and admins.
 */
export function GettingStarted() {
  const tenantId = useAuthStore((state) => state.user?.tenantId);
  const storageKey = `hireblind-setup-hidden-${tenantId ?? ''}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(storageKey) === '1');

  const campaigns = useCampaigns();
  const stats = useSubmissionStats();
  const team = useQuery<unknown[]>({
    queryKey: ['team'],
    queryFn: () => api.get('/iam/team').then((res) => res.data),
  });

  // Say nothing until every answer is in: a checklist that flickers is worse than none.
  if (hidden || !campaigns.data || !stats.data || !team.data) return null;

  const jobs = campaigns.data;
  const draft = jobs.find((job) => job.status === 'DRAFT');
  const steps: Step[] = [
    {
      title: 'Post your first job',
      body: 'Describe the role and list the skills that matter. It is saved as a draft.',
      done: jobs.length > 0,
      action: { label: 'New job', to: '/jobs/new' },
    },
    {
      title: 'Publish it and share the link',
      body: 'Publishing gives the job one application link to send to candidates.',
      done: jobs.some((job) => job.status !== 'DRAFT'),
      action: draft ? { label: 'Open draft', to: jobRoute(draft.id) } : undefined,
    },
    {
      title: 'Receive an application',
      body: 'Each one is anonymised and scored against the job as it arrives.',
      done: (stats.data.TOTAL ?? 0) > 0,
    },
    {
      title: 'Invite your team',
      body: 'Recruiters shortlist and interviewers view. Each role gets only the access it needs.',
      done: team.data.length > 1,
      action: { label: 'Invite', to: '/team' },
    },
  ];
  const completed = steps.filter((step) => step.done).length;
  if (completed === steps.length) return null;
  const next = steps.findIndex((step) => !step.done);

  const hide = () => {
    localStorage.setItem(storageKey, '1');
    setHidden(true);
  };

  return (
    <section aria-labelledby="setup-heading" className="rounded-lg bg-background p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="setup-heading" className="text-md">Set up your workspace</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{completed} of {steps.length} done</p>
        </div>
        <Button variant="ghost" size="sm" onClick={hide}>Hide</Button>
      </div>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-border" aria-hidden>
        <div className="h-full origin-left animate-grow rounded-full bg-foreground" style={{ width: `${(completed / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-3 divide-y">
        {steps.map((step, index) => (
          <li key={step.title} className="flex items-center gap-4 py-3.5">
            <span
              className={cn(
                'tabular flex size-6 shrink-0 items-center justify-center rounded-full text-xs',
                step.done ? 'bg-foreground text-background' : 'border border-input text-muted-foreground',
              )}
            >
              {step.done ? <Check className="size-3.5" aria-hidden /> : index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-sm font-medium', step.done && 'text-muted-foreground')}>
                {step.title}
                {step.done && <span className="sr-only"> (done)</span>}
              </p>
              <p className="text-sm text-muted-foreground">{step.body}</p>
            </div>
            {!step.done && step.action && (
              <Button asChild size="sm" variant={index === next ? 'primary' : 'secondary'}>
                <Link to={step.action.to}>{step.action.label}</Link>
              </Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
