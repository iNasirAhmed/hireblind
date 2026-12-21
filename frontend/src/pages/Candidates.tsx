import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Search, ShieldAlert, Users } from 'lucide-react';
import { useCampaigns, useSubmissions } from '@/lib/queries';
import { STAGES, candidateAlias, candidateRoute, jobRoute, stageKey, type StageKey } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import { downloadCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Avatar, Score, StageBadge, Reference, RelativeDate } from '@/components/ui/candidate';
import { Card, EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';

const UNMATCHED = 'UNMATCHED';

export default function Candidates() {
  const navigate = useNavigate();
  const submissions = useSubmissions();
  const campaigns = useCampaigns();

  // Filters live in the address, so a filtered view can be bookmarked or sent to a colleague.
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const job = params.get('job') ?? '';
  const stage = (params.get('stage') ?? '') in STAGES ? (params.get('stage') as StageKey) : '';
  const sort: 'recent' | 'score' = params.get('sort') === 'score' ? 'score' : 'recent';
  const setParam = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  const setSearch = (value: string) => setParam('q', value);
  const setJob = (value: string) => setParam('job', value);
  const setStage = (value: string) => setParam('stage', value);
  const setSort = (value: string) => setParam('sort', value === 'score' ? 'score' : '');

  const candidates = useMemo(() => submissions.data ?? [], [submissions.data]);
  const jobs = campaigns.data ?? [];
  const jobTitle = (id?: string | null) => jobs.find((item) => item.id === id)?.title;

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = candidates
      .filter((c) => !query || candidateAlias(c).toLowerCase().includes(query))
      .filter((c) => !job || (job === UNMATCHED ? !c.campaignId : c.campaignId === job))
      .filter((c) => !stage || stageKey(c) === stage);
    // The API returns newest first; sorting by score keeps unscored candidates last.
    return sort === 'score' ? [...filtered].sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1)) : filtered;
  }, [candidates, search, job, stage, sort]);

  // The export holds what the list shows and nothing more: no names or contact details.
  const exportCsv = () =>
    downloadCsv(
      `hireblind-candidates-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Reference', 'Job', 'Match score', 'Stage', 'Received', 'Flagged for review'],
      visible.map((c) => [
        candidateAlias(c),
        jobTitle(c.campaignId) ?? 'Not matched to a job',
        c.matchScore != null ? Math.round(c.matchScore) : '',
        STAGES[stageKey(c)].label,
        c.receivedAt?.slice(0, 10),
        c.flaggedSuspicious ? 'Yes' : 'No',
      ]),
    );

  return (
    <>
      <PageHeader
        title="Candidates"
        description="Everyone who has applied, across all jobs. Identities are hidden; each candidate is shown under a reference code."
        actions={visible.length > 0 && <Button onClick={exportCsv} title="Download the candidates shown below, without names or contact details"><Download /> Export CSV</Button>}
      />

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_220px_180px_180px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by reference code" aria-label="Search candidates by reference code" className="pl-8" />
        </div>
        <Select value={job} onChange={(e) => setJob(e.target.value)} aria-label="Filter by job">
          <option value="">All jobs</option>
          {jobs.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          <option value={UNMATCHED}>Not matched to a job</option>
        </Select>
        <Select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Filter by stage">
          <option value="">All stages</option>
          {(Object.keys(STAGES) as StageKey[]).map((key) => <option key={key} value={key}>{STAGES[key].label}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort candidates">
          <option value="recent">Newest first</option>
          <option value="score">Highest match first</option>
        </Select>
      </div>

      <Card>
        {submissions.isLoading ? (
          <LoadingRows />
        ) : submissions.isError ? (
          <ErrorState message={getErrorMessage(submissions.error)} onRetry={() => submissions.refetch()} />
        ) : candidates.length === 0 ? (
          <EmptyState icon={<Users />} title="No candidates yet" description="Candidates appear here once people apply to a published job." />
        ) : visible.length === 0 ? (
          <EmptyState icon={<Search />} title="No candidates match" description="Change or clear the filters to see more." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Candidate</Th>
                <Th>Job</Th>
                <Th>Match</Th>
                <Th>Stage</Th>
                <Th>Received</Th>
              </tr>
            </THead>
            <TBody>
              {visible.map((candidate) => (
                <Tr key={candidate.id} interactive onClick={() => navigate(candidateRoute(candidate.id))}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar hidden />
                      <div className="min-w-0">
                        <Link to={candidateRoute(candidate.id)} className="whitespace-nowrap hover:underline" onClick={(e) => e.stopPropagation()}>
                          <Reference submission={candidate} />
                        </Link>
                        {candidate.flaggedSuspicious && (
                          <p className="flex items-center gap-1 text-xs text-warning"><ShieldAlert className="size-3" aria-hidden /> Flagged for review</p>
                        )}
                      </div>
                    </div>
                  </Td>
                  <Td>
                    {candidate.campaignId ? (
                      <Link to={jobRoute(candidate.campaignId)} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                        {jobTitle(candidate.campaignId) || 'View job'}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Not matched to a job</span>
                    )}
                  </Td>
                  <Td><Score value={candidate.matchScore} /></Td>
                  <Td><StageBadge submission={candidate} /></Td>
                  <Td className="whitespace-nowrap text-muted-foreground"><RelativeDate value={candidate.receivedAt} /></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        {visible.length > 0 && (
          <p className="border-t py-3 text-xs text-muted-foreground">
            Showing {visible.length} of {candidates.length}
          </p>
        )}
      </Card>
    </>
  );
}
