import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, Search, ShieldAlert, Users } from 'lucide-react';
import { api } from '@/lib/api';
import type { Page, Submission } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { useCampaigns } from '@/lib/queries';
import { STAGES, candidateAlias, candidateRoute, jobRoute, stageKey, type StageKey } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import { downloadCsv } from '@/lib/csv';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Avatar, Score, StageBadge, Reference, RelativeDate } from '@/components/ui/candidate';
import { Card, EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';

const UNMATCHED = 'UNMATCHED';

const PAGE_SIZE = 25;

export default function Candidates() {
  const navigate = useNavigate();
  const campaigns = useCampaigns();

  // Filters and the page number live in the address, so a view can be bookmarked or sent to a colleague.
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const job = params.get('job') ?? '';
  const stage = (params.get('stage') ?? '') in STAGES ? (params.get('stage') as StageKey) : '';
  const sort: 'recent' | 'score' = params.get('sort') === 'score' ? 'score' : 'recent';
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0);
  const setParam = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        // Any change to the filters starts again from the first page.
        if (name !== 'page') next.delete('page');
        return next;
      },
      { replace: true },
    );
  const setSearch = (value: string) => setParam('q', value);
  const setJob = (value: string) => setParam('job', value);
  const setStage = (value: string) => setParam('stage', value);
  const setSort = (value: string) => setParam('sort', value === 'score' ? 'score' : '');

  // Typing should not send a request per keystroke.
  const [query, setQuery] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const filters = {
    q: query.trim() || undefined,
    campaignId: job && job !== UNMATCHED ? job : undefined,
    unmatched: job === UNMATCHED || undefined,
    stage: stage || undefined,
    sort,
  };
  // The server filters, sorts and pages, so this stays fast however many people have applied.
  const result = useQuery<Page<Submission>>({
    queryKey: ['submissions', 'search', filters, page],
    queryFn: () => api.get('/submissions/search', { params: { ...filters, page, size: PAGE_SIZE } }).then((res) => res.data),
    placeholderData: keepPreviousData,
  });

  const jobs = campaigns.data ?? [];
  const jobTitle = (id?: string | null) => jobs.find((item) => item.id === id)?.title;
  const visible = result.data?.items ?? [];
  const total = result.data?.total ?? 0;
  const filtered = !!(filters.q || job || stage);
  const first = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const last = Math.min(total, (page + 1) * PAGE_SIZE);

  // The export holds every candidate that matches the filters, not just this page, and nothing
  // the list itself does not show: no names or contact details.
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows: Submission[] = [];
      for (let index = 0; index * 100 < Math.min(total, 5000); index += 1) {
        const res = await api.get<Page<Submission>>('/submissions/search', { params: { ...filters, page: index, size: 100 } });
        rows.push(...res.data.items);
      }
      downloadCsv(
        `hireblind-candidates-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Reference', 'Job', 'Match score', 'Stage', 'Interview step', 'Received', 'Flagged for review'],
        rows.map((c) => [
          candidateAlias(c),
          jobTitle(c.campaignId) ?? 'Not matched to a job',
          c.matchScore != null ? Math.round(c.matchScore) : '',
          STAGES[stageKey(c)].label,
          c.currentStageName ?? '',
          c.receivedAt?.slice(0, 10),
          c.flaggedSuspicious ? 'Yes' : 'No',
        ]),
      );
    } catch (error) {
      toast.error(getErrorMessage(error, 'The export could not be created.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Candidates"
        description="Everyone who has applied, across all jobs. Identities are hidden; each candidate is shown under a reference code."
        actions={total > 0 && <Button onClick={exportCsv} loading={exporting} title="Download every candidate that matches these filters, without names or contact details"><Download /> Export CSV</Button>}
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
        {result.isLoading ? (
          <LoadingRows />
        ) : result.isError ? (
          <ErrorState message={getErrorMessage(result.error)} onRetry={() => result.refetch()} />
        ) : total === 0 && !filtered ? (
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
        {total > 0 && (
          <div className="flex items-center justify-between gap-4 border-t py-3">
            <p className="tabular text-xs text-muted-foreground" role="status">
              {first}–{last} of {total}
            </p>
            {total > PAGE_SIZE && (
              <div className="flex items-center gap-1.5">
                <Button size="sm" disabled={page === 0} onClick={() => setParam('page', page > 1 ? String(page - 1) : '')}><ChevronLeft /> Previous</Button>
                <Button size="sm" disabled={last >= total} onClick={() => setParam('page', String(page + 1))}>Next <ChevronRight /></Button>
              </div>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
