import { useMemo } from 'react';
import { useScores } from '@/lib/queries';
import { stageKey } from '@/lib/display';
import type { Campaign, Submission } from '@/lib/types';
import { Card, CardBody, CardHeader, EmptyState, Skeleton, Stat } from '@/components/ui/page';
import { ColumnChart } from '@/components/ui/column-chart';

const RANGES: [string, number, number][] = [['0–19', 0, 19], ['20–39', 20, 39], ['40–59', 40, 59], ['60–79', 60, 79], ['80–100', 80, 100]];

/**
 * What the applications for a job look like taken together: how strong the field is, and
 * which of the required skills are easy or hard to find in it.
 */
export function JobInsights({ job, candidates, backupSlots }: { job: Campaign; candidates: Submission[]; backupSlots: number }) {
  const scored = useMemo(() => candidates.filter((candidate) => candidate.matchScore != null), [candidates]);
  const scores = useScores(scored);
  const loadingSkills = scores.some((query) => query.isLoading);

  const distribution = RANGES.map(([name, low, high]) => ({
    name,
    value: scored.filter((candidate) => {
      const value = Math.round(candidate.matchScore ?? 0);
      return value >= low && value <= high;
    }).length,
  }));
  const average = scored.length ? Math.round(scored.reduce((sum, candidate) => sum + (candidate.matchScore ?? 0), 0) / scored.length) : null;
  const shortlisted = candidates.filter((candidate) => stageKey(candidate) === 'PRIMARY').length;
  const backups = candidates.filter((candidate) => stageKey(candidate) === 'BUFFER').length;

  // For each required skill, how many scored candidates were found to have it.
  const withDetail = scores.filter((query) => query.data).length;
  const coverage = job.requiredSkills
    .map((skill) => ({
      skill,
      have: scores.filter((query) => query.data?.matchedSkills?.some((matched) => matched.toLowerCase() === skill.toLowerCase())).length,
    }))
    .sort((a, b) => b.have - a.have);
  const rarest = coverage.length > 1 && withDetail > 0 ? coverage[coverage.length - 1] : null;

  if (candidates.length === 0) {
    return <Card><EmptyState title="Nothing to show yet" description="Insights appear once candidates have applied and been scored." /></Card>;
  }

  return (
    <div className="space-y-12">
      <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:gap-x-8 lg:grid-cols-4">
        <Stat label="Applications" value={candidates.length} hint={`${scored.length} scored`} />
        <Stat label="Average match" value={average ?? '—'} hint="Out of 100, across scored candidates" />
        <Stat label="Shortlist" value={`${shortlisted} of ${job.totalVacancies}`} hint="Places filled" />
        <Stat label="Backups" value={`${backups} of ${backupSlots}`} hint="Reserve places filled" />
      </div>

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Card>
          <CardHeader title="Match scores" description="How many candidates fall in each range." />
          <ColumnChart columns={distribution} unit={['candidate', 'candidates']} label="Candidates by match score range" />
        </Card>

        <Card>
          <CardHeader title="Skill coverage" description="How many scored candidates have each required skill." />
          <CardBody>
            {job.requiredSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground">This job lists no required skills.</p>
            ) : loadingSkills ? (
              <div className="space-y-4" role="status" aria-label="Loading skill coverage">
                {job.requiredSkills.slice(0, 5).map((skill) => <Skeleton key={skill} className="h-4 w-full" />)}
              </div>
            ) : withDetail === 0 ? (
              <p className="text-sm text-muted-foreground">No candidate has been scored yet.</p>
            ) : (
              <>
                <ul className="space-y-3.5">
                  {coverage.map(({ skill, have }, index) => (
                    <li key={skill} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-4 text-sm">
                      <span className="truncate" title={skill}>{skill}</span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <span
                          className="block h-full origin-left animate-grow rounded-full bg-foreground"
                          style={{ width: `${(have / withDetail) * 100}%`, animationDelay: `${index * 40}ms` }}
                        />
                      </span>
                      <span className="tabular text-muted-foreground"><span className="font-medium text-foreground">{have}</span> of {withDetail}</span>
                    </li>
                  ))}
                </ul>
                {rarest && rarest.have < withDetail && (
                  <p className="mt-6 border-t pt-4 text-sm text-muted-foreground">
                    Hardest to find: <span className="font-medium text-foreground">{rarest.skill}</span>, in {rarest.have} of {withDetail} candidates.
                  </p>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
