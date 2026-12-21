import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Check, Minus, ShieldAlert } from 'lucide-react';
import { useCampaign, useProfiles, useScores, useSubmissions } from '@/lib/queries';
import { candidateRoute, jobRoute } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import type { Submission } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Avatar, StageBadge, Reference } from '@/components/ui/candidate';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui/page';
import { cn } from '@/lib/utils';

const MAX = 3;

/** One row of the comparison: a label, then one cell per candidate. */
function Row({ label, children, className }: { label: ReactNode; children: ReactNode[]; className?: string }) {
  return (
    <>
      <div className={cn('border-t py-4 pr-4 text-sm text-muted-foreground', className)}>{label}</div>
      {children.map((cell, index) => (
        <div key={index} className={cn('border-t py-4 pr-6 text-sm', className)}>{cell}</div>
      ))}
    </>
  );
}

/**
 * Two or three candidates for the same job, side by side. Everything shown is about the work:
 * the match, each required skill, and the anonymised background. Identity plays no part.
 */
export default function CompareCandidates() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const job = useCampaign(id);
  const submissions = useSubmissions(id);

  const ids = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, MAX);
  const chosen = ids
    .map((candidateId) => submissions.data?.find((item) => item.id === candidateId))
    .filter((item): item is Submission => !!item);
  const scores = useScores(chosen);
  const profiles = useProfiles(chosen);

  const crumbs = [{ label: 'Jobs', to: '/jobs' }, { label: job.data?.title ?? 'Job', to: jobRoute(id) }, { label: 'Compare' }];

  if (job.isLoading || submissions.isLoading) {
    return <div className="space-y-6" role="status" aria-label="Loading comparison"><Skeleton className="h-8 w-64" /><Skeleton className="h-96 w-full" /></div>;
  }
  if (job.isError || submissions.isError) {
    return <Card><ErrorState message={getErrorMessage(job.error ?? submissions.error)} onRetry={() => { job.refetch(); submissions.refetch(); }} /></Card>;
  }
  if (chosen.length < 2) {
    return (
      <>
        <PageHeader crumbs={crumbs} title="Compare candidates" />
        <Card>
          <EmptyState
            title="Choose two or three candidates"
            description="Tick the candidates you want to compare in the job's candidate list, then choose Compare."
            action={<Button asChild><Link to={jobRoute(id)}>Back to the job</Link></Button>}
          />
        </Card>
      </>
    );
  }

  const best = Math.max(...chosen.map((candidate) => candidate.matchScore ?? -1));
  const has = (index: number, skill: string) => {
    const score = scores[index].data;
    if (!score) return null;
    if (score.matchedSkills?.some((item) => item.toLowerCase() === skill.toLowerCase())) return true;
    if (score.missingSkills?.some((item) => item.toLowerCase() === skill.toLowerCase())) return false;
    return null;
  };
  const text = (value?: string | null) => value || <span className="text-muted-foreground">—</span>;

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title="Compare candidates"
        description={`${chosen.length} candidates for ${job.data?.title ?? 'this job'}, compared on the work alone.`}
        actions={<Button asChild><Link to={jobRoute(id)}>Back to the job</Link></Button>}
      />

      <div className="overflow-x-auto">
        <div className="grid min-w-[640px]" style={{ gridTemplateColumns: `9.5rem repeat(${chosen.length}, minmax(0, 1fr))` }}>
          <Row label={<span className="sr-only">Candidate</span>} className="border-t-0 pb-6 pt-0">
            {chosen.map((candidate) => (
              <div key={candidate.id} className="flex items-center gap-3">
                <Avatar hidden size="lg" />
                <div className="min-w-0">
                  <Link to={candidateRoute(candidate.id)} className="block truncate text-md font-semibold text-foreground hover:underline"><Reference submission={candidate} /></Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StageBadge submission={candidate} />
                    {candidate.flaggedSuspicious && <span className="flex items-center gap-1 text-xs text-warning"><ShieldAlert className="size-3" aria-hidden /> Flagged</span>}
                  </div>
                </div>
              </div>
            ))}
          </Row>

          <Row label="Match">
            {chosen.map((candidate) =>
              candidate.matchScore == null ? (
                <span key={candidate.id} className="text-muted-foreground">Not scored</span>
              ) : (
                <div key={candidate.id}>
                  <p className="tabular font-serif text-4xl leading-none tracking-tight">
                    {Math.round(candidate.matchScore)}
                    {chosen.length > 1 && candidate.matchScore === best && <span className="ml-2 align-middle font-sans text-xs font-medium tracking-normal text-success">Highest</span>}
                  </p>
                  <div className="mt-3 h-1 max-w-40 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className="h-full origin-left animate-grow rounded-full bg-foreground" style={{ width: `${Math.max(0, Math.min(100, candidate.matchScore))}%` }} />
                  </div>
                </div>
              ),
            )}
          </Row>

          <Row label="Experience">
            {chosen.map((candidate) => (
              <span key={candidate.id} className="font-medium">
                {candidate.yearsOfExperience != null ? `${candidate.yearsOfExperience} ${candidate.yearsOfExperience === 1 ? 'year' : 'years'}` : text(null)}
              </span>
            ))}
          </Row>
          <Row label="Current role">
            {chosen.map((candidate) => <span key={candidate.id} className="font-medium">{text(candidate.currentJobRole)}</span>)}
          </Row>

          {(job.data?.requiredSkills ?? []).map((skill, skillIndex) => (
            <Row key={skill} label={skill} className={cn('py-3', skillIndex === 0 && 'mt-6')}>
              {chosen.map((candidate, index) => {
                const result = has(index, skill);
                if (scores[index].isLoading) return <Skeleton key={candidate.id} className="h-4 w-20" />;
                return result === true ? (
                  <span key={candidate.id} className="flex items-center gap-1.5"><Check className="size-4 text-success" aria-hidden /> Has it</span>
                ) : result === false ? (
                  <span key={candidate.id} className="flex items-center gap-1.5 text-muted-foreground"><Minus className="size-4" aria-hidden /> Missing</span>
                ) : (
                  <span key={candidate.id} className="text-muted-foreground">—</span>
                );
              })}
            </Row>
          ))}

          <Row label="Assessment" className="mt-6">
            {chosen.map((candidate, index) =>
              scores[index].isLoading ? <Skeleton key={candidate.id} className="h-20 w-full" /> : <p key={candidate.id} className="leading-6">{text(scores[index].data?.summaryReason)}</p>,
            )}
          </Row>
          <Row label="Background">
            {chosen.map((candidate, index) =>
              profiles[index].isLoading ? <Skeleton key={candidate.id} className="h-20 w-full" /> : <p key={candidate.id} className="whitespace-pre-wrap leading-6">{text(profiles[index].data?.experienceSummary)}</p>,
            )}
          </Row>
          <Row label="Education">
            {chosen.map((candidate, index) =>
              profiles[index].isLoading ? <Skeleton key={candidate.id} className="h-10 w-full" /> : <p key={candidate.id} className="whitespace-pre-wrap leading-6">{text(profiles[index].data?.educationSummaryRedacted)}</p>,
            )}
          </Row>
        </div>
      </div>
    </>
  );
}
