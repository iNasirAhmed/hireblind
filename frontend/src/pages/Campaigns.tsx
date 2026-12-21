import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Briefcase, ChevronDown, ExternalLink, Link2, Plus, Search } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { hasAdminPrivileges } from '@/lib/roles';
import { useCampaigns, useSubmissionStats, useTenant } from '@/lib/queries';
import { formatDate, jobRoute, jobStatus } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import type { CampaignStatus } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ActionsMenu, ActionsMenuItem } from '@/components/ui/menu';
import { Card, EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';

type Filter = 'ALL' | CampaignStatus;

export default function Campaigns() {
  const navigate = useNavigate();
  const isAdmin = hasAdminPrivileges(useAuthStore((state) => state.user?.role));
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');

  const campaigns = useCampaigns();
  const stats = useSubmissionStats();
  const jobs = useMemo(() => campaigns.data ?? [], [campaigns.data]);

  const count = (status: CampaignStatus) => jobs.filter((job) => job.status === status).length;
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs
      .filter((job) => filter === 'ALL' || job.status === filter)
      .filter((job) => !query || [job.title, job.department, job.locationType, job.employmentType].some((v) => v?.toLowerCase().includes(query)));
  }, [jobs, filter, search]);

  // One public page lists every open role; it is the link to put on the company's own site.
  const tenant = useTenant();
  const careersUrl = tenant.data?.slug ? `${window.location.origin}/careers/${tenant.data.slug}` : null;
  const copyCareersLink = async () => {
    if (!careersUrl) return;
    try {
      await navigator.clipboard.writeText(careersUrl);
      toast.success('Careers page link copied.');
    } catch {
      toast.error('Could not copy the link.');
    }
  };

  // The careers page gets one control: its two actions, copying the link and opening it, are in a menu.
  const careersMenu = careersUrl && (
    <ActionsMenu trigger={<Button>Careers page <ChevronDown className="text-muted-foreground" aria-hidden /></Button>}>
      <ActionsMenuItem onSelect={() => void copyCareersLink()}><Link2 /> Copy link</ActionsMenuItem>
      <ActionsMenuItem onSelect={() => window.open(careersUrl, '_blank', 'noopener,noreferrer')}><ExternalLink /> Open in a new tab</ActionsMenuItem>
    </ActionsMenu>
  );
  const newJobButton = isAdmin && <Button variant="primary" onClick={() => navigate('/jobs/new')}><Plus /> New job</Button>;
  // With no jobs there is nothing to list on a careers page, and the one thing to do is offered
  // once, in the middle of the page, not a second time in the header.
  const noJobsYet = campaigns.isSuccess && jobs.length === 0;

  return (
    <>
      <PageHeader
        title="Jobs"
        description="Every role your company is hiring for, and how many candidates each has."
        actions={!noJobsYet && <>{jobs.length > 0 && careersMenu}{newJobButton}</>}
      />

      <Tabs<Filter>
        label="Filter jobs by status"
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'ALL', label: 'All', count: jobs.length },
          { value: 'ACTIVE', label: 'Open', count: count('ACTIVE') },
          { value: 'DRAFT', label: 'Draft', count: count('DRAFT') },
          { value: 'CLOSED', label: 'Closed', count: count('CLOSED') },
          { value: 'ARCHIVED', label: 'Archived', count: count('ARCHIVED') },
        ]}
        trailing={
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search jobs" aria-label="Search jobs" className="h-8 pl-8" />
          </div>
        }
      />

      <Card>
        {campaigns.isLoading ? (
          <LoadingRows />
        ) : campaigns.isError ? (
          <ErrorState message={getErrorMessage(campaigns.error)} onRetry={() => campaigns.refetch()} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={<Briefcase />}
            title="No jobs yet"
            description={isAdmin ? 'Create your first job, publish it, and share the application link.' : 'Jobs appear here once an admin creates them.'}
            action={newJobButton}
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={<Search />} title="No jobs match" description="Try a different search or status." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Job</Th>
                <Th>Type</Th>
                <Th className="text-right">Candidates</Th>
                <Th className="text-right">Vacancies</Th>
                <Th>Status</Th>
                <Th>Created</Th>
              </tr>
            </THead>
            <TBody>
              {visible.map((job) => {
                const status = jobStatus(job.status);
                return (
                  <Tr key={job.id} interactive onClick={() => navigate(jobRoute(job.id))}>
                    <Td>
                      <Link to={jobRoute(job.id)} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{job.title}</Link>
                      <p className="text-xs text-muted-foreground">{job.department || 'No department'}</p>
                    </Td>
                    <Td className="text-muted-foreground">
                      {[job.employmentType, job.locationType].filter(Boolean).join(' · ') || '—'}
                    </Td>
                    <Td className="tabular text-right">{stats.data?.campaignStats?.[job.id] ?? 0}</Td>
                    <Td className="tabular text-right">{job.totalVacancies}</Td>
                    <Td><Badge tone={status.tone}>{status.label}</Badge></Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{formatDate(job.createdAt)}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
