import { Link, useNavigate } from 'react-router-dom';
import { Briefcase, Plus, Users } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { hasAdminPrivileges } from '@/lib/roles';
import { useCampaigns, useSubmissionStats, useSubmissions } from '@/lib/queries';
import { candidateRoute, formatDate, jobRoute, jobStatus, stageKey } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, Score, StageBadge, Reference } from '@/components/ui/candidate';
import { Card, CardHeader, EmptyState, ErrorState, LoadingRows, PageHeader, Stat } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { GettingStarted } from '@/components/hiring/GettingStarted';
import { ApplicationsChart } from '@/components/hiring/ApplicationsChart';

const RECENT_LIMIT = 6;

export default function Dashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isAdmin = hasAdminPrivileges(user?.role);

  const campaigns = useCampaigns();
  const submissions = useSubmissions();
  const stats = useSubmissionStats();

  const jobs = campaigns.data ?? [];
  const candidates = submissions.data ?? [];
  const openJobs = jobs.filter((job) => job.status === 'ACTIVE');
  const awaitingDecision = candidates.filter((c) => c.matchScore != null && (c.pipelineStage ?? 'SCREENED') === 'SCREENED').length;
  const flagged = candidates.filter((c) => c.flaggedSuspicious).length;
  // Shortlisted candidates, furthest along first: the people the team is actively meeting.
  const interviewing = candidates
    .filter((c) => stageKey(c) === 'PRIMARY')
    .sort((a, b) => Number(!!b.currentStageId) - Number(!!a.currentStageId) || (b.matchScore ?? -1) - (a.matchScore ?? -1));
  const jobTitle = (id?: string | null) => jobs.find((job) => job.id === id)?.title;
  const figure = (loading: boolean, failed: boolean, value: number | undefined) => (loading ? '…' : failed ? '—' : value ?? 0);

  return (
    <>
      <PageHeader
        tabTitle="Overview"
        title={user?.fullName ? `${campaigns.data?.length === 0 ? 'Welcome' : 'Welcome back'}, ${user.fullName.split(' ')[0]}` : 'Overview'}
        description="Where your open jobs and candidates stand right now."
        actions={isAdmin && (
          <Button variant="primary" onClick={() => navigate('/jobs/new')}><Plus /> New job</Button>
        )}
      />

      {isAdmin && <GettingStarted />}

      <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:gap-x-8 lg:grid-cols-4">
        <Stat label="Open jobs" value={figure(campaigns.isLoading, campaigns.isError, openJobs.length)} hint={`${jobs.filter((j) => j.status === 'DRAFT').length} in draft`} />
        <Stat label="Candidates" value={figure(stats.isLoading, stats.isError, stats.data?.TOTAL)} hint={`${stats.data?.applicationsWeekly ?? 0} in the last 7 days`} />
        <Stat label="Awaiting a decision" value={figure(submissions.isLoading, submissions.isError, awaitingDecision)} hint="Scored, not yet shortlisted or rejected" />
        <Stat label="Flagged for review" value={figure(submissions.isLoading, submissions.isError, flagged)} hint="Possible attempts to manipulate scoring" />
      </div>

      {candidates.length > 0 && <ApplicationsChart submissions={candidates} />}

      {interviewing.length > 0 && (
        <Card>
          <CardHeader
            title="In interviews"
            description="Candidates on a shortlist, and the step each one is at."
            actions={<p className="text-sm text-muted-foreground"><span className="tabular font-medium text-foreground">{interviewing.length}</span> on a shortlist</p>}
          />
          <ul className="divide-y">
            {interviewing.slice(0, RECENT_LIMIT).map((candidate) => (
              <li key={candidate.id}>
                <Link to={candidateRoute(candidate.id)} className="-mx-3 flex items-center gap-3 rounded-md px-3 py-3 hover:bg-background">
                  <Avatar hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm"><Reference submission={candidate} /></p>
                    <p className="truncate text-xs text-muted-foreground">{jobTitle(candidate.campaignId) || 'Job'}</p>
                  </div>
                  {candidate.currentStageName
                    ? <Badge tone="brand">{candidate.currentStageName}</Badge>
                    : <span className="text-sm text-muted-foreground">Not started</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-2">
        <Card>
          <CardHeader title="Open jobs" actions={<Button asChild variant="link"><Link to="/jobs">All jobs</Link></Button>} />
          {campaigns.isLoading ? (
            <LoadingRows rows={4} />
          ) : campaigns.isError ? (
            <ErrorState message={getErrorMessage(campaigns.error)} onRetry={() => campaigns.refetch()} />
          ) : openJobs.length === 0 ? (
            <EmptyState
              icon={<Briefcase />}
              title="No open jobs"
              description={isAdmin ? 'Create a job and publish it to start receiving applications.' : 'An admin has not published a job yet.'}
              action={isAdmin && <Button variant="primary" size="sm" onClick={() => navigate('/jobs/new')}><Plus /> New job</Button>}
            />
          ) : (
            <Table>
              <THead>
                <tr><Th>Job</Th><Th className="text-right">Candidates</Th><Th className="text-right">Vacancies</Th></tr>
              </THead>
              <TBody>
                {openJobs.slice(0, RECENT_LIMIT).map((job) => (
                  <Tr key={job.id} interactive onClick={() => navigate(jobRoute(job.id))}>
                    <Td>
                      <Link to={jobRoute(job.id)} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{job.title}</Link>
                      <p className="text-xs text-muted-foreground">{job.department || 'No department'} · opened {formatDate(job.createdAt)}</p>
                    </Td>
                    <Td className="tabular text-right">{stats.data?.campaignStats?.[job.id] ?? 0}</Td>
                    <Td className="tabular text-right">{job.totalVacancies}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Recent candidates" actions={<Button asChild variant="link"><Link to="/candidates">All candidates</Link></Button>} />
          {submissions.isLoading ? (
            <LoadingRows rows={4} />
          ) : submissions.isError ? (
            <ErrorState message={getErrorMessage(submissions.error)} onRetry={() => submissions.refetch()} />
          ) : candidates.length === 0 ? (
            <EmptyState icon={<Users />} title="No candidates yet" description="Applications appear here as they arrive, with identities hidden." />
          ) : (
            <ul className="divide-y">
              {candidates.slice(0, RECENT_LIMIT).map((candidate) => (
                <li key={candidate.id}>
                  <Link to={candidateRoute(candidate.id)} className="-mx-3 flex items-center gap-3 rounded-md px-3 py-3 hover:bg-background">
                    <Avatar hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm"><Reference submission={candidate} /></p>
                      <p className="truncate text-xs text-muted-foreground">{jobTitle(candidate.campaignId) || 'Not matched to a job'}</p>
                    </div>
                    <Score value={candidate.matchScore} />
                    <span className="hidden sm:block"><StageBadge submission={candidate} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {jobs.some((job) => job.status === 'DRAFT') && isAdmin && (
        <Card>
          <CardHeader title="Drafts" description="Not visible to applicants until published." />
          <ul className="divide-y">
            {jobs.filter((job) => job.status === 'DRAFT').slice(0, RECENT_LIMIT).map((job) => (
              <li key={job.id}>
                <Link to={jobRoute(job.id)} className="-mx-3 flex items-center justify-between gap-3 rounded-md px-3 py-3 hover:bg-background">
                  <span className="truncate text-sm font-medium">{job.title}</span>
                  <Badge tone={jobStatus(job.status).tone}>{jobStatus(job.status).label}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
