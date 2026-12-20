import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, ExternalLink, ShieldAlert, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { canDecide, hasAdminPrivileges } from '@/lib/roles';
import { useCampaign, useSubmissions } from '@/lib/queries';
import { useAction } from '@/lib/useAction';
import { STAGES, candidateAlias, candidateRoute, formatDate, jobStatus, stageKey, type StageKey } from '@/lib/display';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { Campaign, Submission } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Field } from '@/components/ui/input';
import { Avatar, Score, StageBadge } from '@/components/ui/candidate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Callout, Card, CardBody, CardHeader, DescriptionList, EmptyState, ErrorState, LoadingRows, PageHeader, Skeleton } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { RejectDialog } from '@/components/hiring/RejectDialog';

type Tab = 'candidates' | 'pipeline' | 'details';
type Transition = 'activate' | 'close' | 'archive';

const TRANSITIONS: Record<Transition, { done: string }> = {
  activate: { done: 'Job published. It now accepts applications.' },
  close: { done: 'Job closed. It no longer accepts applications.' },
  archive: { done: 'Job archived.' },
};

export default function CampaignDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role);
  const isAdmin = hasAdminPrivileges(role);
  const mayDecide = canDecide(role);

  const [tab, setTab] = useState<Tab>('candidates');
  const [rejecting, setRejecting] = useState<Submission | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const campaign = useCampaign(id);
  const submissions = useSubmissions(id);
  const refresh = [['submissions'], ['submission-stats']];

  const transition = useAction<Transition>({
    run: (action) => api.post(`/campaigns/${id}/${action}`),
    invalidate: [['campaign', id], ['campaigns']],
    onDone: () => setConfirmClose(false),
  });
  const shortlist = useAction<string>({
    run: (submissionId) => api.post(`/submissions/${submissionId}/shortlist`, null, { params: { campaignId: id } }),
    success: 'Candidate shortlisted.',
    invalidate: refresh,
  });
  const moveToPrimary = useAction<string>({
    // Admins use the capacity-checked promotion; recruiters approve a backup candidate.
    run: (submissionId) => api.post(`/submissions/${submissionId}/${isAdmin ? 'promote' : 'shortlist/approve-buffer'}`),
    success: 'Candidate moved to the shortlist.',
    invalidate: refresh,
  });
  const reject = useAction<{ submissionId: string; reason: string }>({
    run: ({ submissionId, reason }) => api.post(`/submissions/${submissionId}/shortlist/reject`, { reason }),
    success: 'Candidate rejected.',
    invalidate: refresh,
    onDone: () => setRejecting(null),
  });
  const generate = useAction({
    run: () => api.post(`/submissions/campaigns/${id}/shortlist/generate`),
    success: 'Shortlist generated from match scores.',
    invalidate: refresh,
  });

  if (campaign.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading job">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (campaign.isError || !campaign.data) {
    const missing = getErrorStatus(campaign.error) === 404;
    return (
      <Card>
        {missing ? (
          <EmptyState title="Job not found" description="It may have been deleted, or it belongs to another workspace." action={<Button asChild><Link to="/jobs">Back to jobs</Link></Button>} />
        ) : (
          <ErrorState message={getErrorMessage(campaign.error)} onRetry={() => campaign.refetch()} />
        )}
      </Card>
    );
  }

  const job = campaign.data;
  const status = jobStatus(job.status);
  const candidates = submissions.data ?? [];
  const byStage = (key: StageKey) => candidates.filter((c) => stageKey(c) === key);
  const applicationUrl = job.status === 'ACTIVE' && job.publicSlug ? `${window.location.origin}/apply/${job.publicSlug}` : null;
  const backupSlots = job.totalVacancies * job.bufferMultiplier;

  const copyLink = async () => {
    if (!applicationUrl) return;
    try {
      await navigator.clipboard.writeText(applicationUrl);
      toast.success('Application link copied.');
    } catch {
      toast.error('Could not copy. Select the link and copy it manually.');
    }
  };

  const rowActions = (candidate: Submission) => {
    if (!mayDecide) return null;
    const key = stageKey(candidate);
    if (key === 'SCREENED') {
      return (
        <>
          <Button size="sm" loading={shortlist.isPending && shortlist.variables === candidate.id} onClick={() => shortlist.mutate(candidate.id)}>Shortlist</Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(candidate)}>Reject</Button>
        </>
      );
    }
    if (key === 'BUFFER') {
      return (
        <>
          <Button size="sm" loading={moveToPrimary.isPending && moveToPrimary.variables === candidate.id} onClick={() => moveToPrimary.mutate(candidate.id)}>Move to shortlist</Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(candidate)}>Reject</Button>
        </>
      );
    }
    if (key === 'PRIMARY') {
      return <Button size="sm" variant="ghost" onClick={() => setRejecting(candidate)}>Reject</Button>;
    }
    return null;
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Jobs', to: '/jobs' }, { label: job.title }]}
        title={<span className="flex flex-wrap items-center gap-2.5">{job.title} <Badge tone={status.tone}>{status.label}</Badge></span>}
        meta={
          <>
            {[job.department, job.employmentType, job.locationType].filter(Boolean).map((item) => <span key={item}>{item}</span>)}
            <span>{job.totalVacancies} {job.totalVacancies === 1 ? 'vacancy' : 'vacancies'}</span>
            <span>Created {formatDate(job.createdAt)}</span>
          </>
        }
        actions={isAdmin && (
          <>
            {job.status === 'DRAFT' && (
              <Button variant="primary" loading={transition.isPending} onClick={() => transition.mutate('activate', { onSuccess: () => toast.success(TRANSITIONS.activate.done) })}>Publish job</Button>
            )}
            {job.status === 'ACTIVE' && <Button onClick={() => setConfirmClose(true)}>Close job</Button>}
            {job.status === 'CLOSED' && (
              <Button loading={transition.isPending} onClick={() => transition.mutate('archive', { onSuccess: () => toast.success(TRANSITIONS.archive.done) })}>Archive</Button>
            )}
          </>
        )}
      />

      {job.status === 'DRAFT' && (
        <Callout tone="neutral" title="This job is a draft">
          Applicants cannot see it yet. {isAdmin ? 'Publish it to get an application link.' : 'An admin needs to publish it.'}
        </Callout>
      )}
      {applicationUrl && (
        <Callout
          tone="brand"
          title="Application link"
          action={
            <div className="flex gap-2">
              <Button size="sm" onClick={copyLink}><Copy /> Copy</Button>
              <Button size="sm" asChild><a href={applicationUrl} target="_blank" rel="noreferrer"><ExternalLink /> Open</a></Button>
            </div>
          }
        >
          <span className="break-all font-mono text-xs">{applicationUrl}</span>
        </Callout>
      )}

      <Tabs<Tab>
        label="Job sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'candidates', label: 'Candidates', count: candidates.length },
          { value: 'pipeline', label: 'Pipeline' },
          { value: 'details', label: 'Details' },
        ]}
      />

      {tab === 'candidates' && (
        <Card>
          <CardHeader
            title="Ranked by match score"
            description="Names and contact details stay hidden until an admin reveals a candidate."
            actions={mayDecide && job.status === 'CLOSED' && candidates.length > 0 && (
              <Button loading={generate.isPending} onClick={() => generate.mutate()}>Generate shortlist</Button>
            )}
          />
          {submissions.isLoading ? (
            <LoadingRows />
          ) : submissions.isError ? (
            <ErrorState message={getErrorMessage(submissions.error)} onRetry={() => submissions.refetch()} />
          ) : candidates.length === 0 ? (
            <EmptyState
              icon={<Users />}
              title="No candidates yet"
              description={job.status === 'ACTIVE' ? 'Share the application link above. Candidates appear here as they apply.' : 'Candidates appear here once the job is published and people apply.'}
            />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th className="w-10 text-right">#</Th>
                  <Th>Candidate</Th>
                  <Th>Match</Th>
                  <Th>Stage</Th>
                  <Th>Received</Th>
                  <Th><span className="sr-only">Actions</span></Th>
                </tr>
              </THead>
              <TBody>
                {candidates.map((candidate, index) => (
                  <Tr key={candidate.id} interactive onClick={() => navigate(candidateRoute(candidate.id))}>
                    <Td className="tabular text-right text-muted-foreground">{index + 1}</Td>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar hidden />
                        <div className="min-w-0">
                          <Link to={candidateRoute(candidate.id)} className="whitespace-nowrap font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                            {candidateAlias(candidate)}
                          </Link>
                          {candidate.flaggedSuspicious && (
                            <p className="flex items-center gap-1 text-xs text-warning"><ShieldAlert className="size-3" aria-hidden /> Flagged for review</p>
                          )}
                        </div>
                      </div>
                    </Td>
                    <Td><Score value={candidate.matchScore} /></Td>
                    <Td><StageBadge submission={candidate} /></Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{formatDate(candidate.receivedAt)}</Td>
                    <Td onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1.5">{rowActions(candidate)}</div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}

      {tab === 'pipeline' && (
        submissions.isError ? (
          <Card><ErrorState message={getErrorMessage(submissions.error)} onRetry={() => submissions.refetch()} /></Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {(['SCREENED', 'PRIMARY', 'BUFFER', 'REJECTED'] as StageKey[]).map((key) => {
              const inStage = byStage(key);
              const capacity = key === 'PRIMARY' ? job.totalVacancies : key === 'BUFFER' ? backupSlots : null;
              return (
                <section key={key} className="flex min-h-[220px] flex-col rounded-lg border bg-muted/40" aria-label={STAGES[key].label}>
                  <header className="border-b px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm">{STAGES[key].label}</h3>
                      <span className="tabular text-xs text-muted-foreground">{capacity != null ? `${inStage.length} of ${capacity}` : inStage.length}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{STAGES[key].description}</p>
                  </header>
                  <ul className="flex-1 space-y-2 p-2">
                    {submissions.isLoading && <li><Skeleton className="h-14 w-full" /></li>}
                    {!submissions.isLoading && inStage.length === 0 && (
                      <li className="px-2 py-6 text-center text-xs text-muted-foreground">No candidates</li>
                    )}
                    {inStage.map((candidate) => (
                      <li key={candidate.id}>
                        <Link to={candidateRoute(candidate.id)} className="block rounded-md border bg-card p-2.5 hover:border-foreground/30">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium">{candidateAlias(candidate)}</span>
                            {candidate.flaggedSuspicious && <ShieldAlert className="size-3.5 shrink-0 text-warning" aria-label="Flagged for review" />}
                          </div>
                          <Score value={candidate.matchScore} className="mt-1.5" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )
      )}

      {tab === 'details' && <JobDetails job={job} backupSlots={backupSlots} isAdmin={isAdmin} />}

      <RejectDialog
        open={!!rejecting}
        candidate={rejecting ? candidateAlias(rejecting) : ''}
        pending={reject.isPending}
        onCancel={() => setRejecting(null)}
        onConfirm={(reason) => rejecting && reject.mutate({ submissionId: rejecting.id, reason })}
      />

      <Dialog open={confirmClose} onOpenChange={setConfirmClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close this job?</DialogTitle>
            <DialogDescription>
              The application link stops working and no new candidates can apply. This cannot be reopened; you can still review, shortlist and reveal existing candidates.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setConfirmClose(false)}>Keep open</Button>
            <Button variant="primary" loading={transition.isPending} onClick={() => transition.mutate('close', { onSuccess: () => toast.success(TRANSITIONS.close.done) })}>Close job</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function JobDetails({ job, backupSlots, isAdmin }: { job: Campaign; backupSlots: number; isAdmin: boolean }) {
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState('');

  const remove = useAction({
    run: () => api.delete(`/campaigns/${job.id}`),
    success: 'Job deleted.',
    invalidate: [['campaigns']],
    onDone: () => navigate('/jobs'),
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Role" />
        <CardBody className="space-y-5">
          <DescriptionList
            columns={4}
            items={[
              { label: 'Department', value: job.department || '—' },
              { label: 'Employment', value: job.employmentType || '—' },
              { label: 'Location', value: job.locationType || '—' },
              { label: 'Shortlist size', value: `${job.totalVacancies} + ${backupSlots} backup` },
            ]}
          />
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Description</h3>
            <p className="mt-1.5 max-w-3xl whitespace-pre-wrap text-sm leading-6">{job.description || 'No description provided.'}</p>
          </div>
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Required skills</h3>
            {job.requiredSkills.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {job.requiredSkills.map((skill) => <li key={skill}><Badge>{skill}</Badge></li>)}
              </ul>
            ) : (
              <p className="mt-1.5 text-sm text-muted-foreground">None listed. Candidates are scored against the description only.</p>
            )}
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Application questions" description="Asked on the public application form." />
          {job.screeningQuestions.length === 0 ? (
            <CardBody><p className="text-sm text-muted-foreground">No additional questions.</p></CardBody>
          ) : (
            <ol className="divide-y">
              {job.screeningQuestions.map((question, index) => (
                <li key={question.id} className="flex gap-3 px-4 py-2.5 text-sm">
                  <span className="tabular text-muted-foreground">{index + 1}.</span>
                  <span className="flex-1">{question.questionText}</span>
                  {!question.isRequired && <span className="text-xs text-muted-foreground">Optional</span>}
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card>
          <CardHeader title="Interview plan" description="The steps your team follows after shortlisting." />
          {job.pipelineStages.length === 0 ? (
            <CardBody><p className="text-sm text-muted-foreground">No steps defined.</p></CardBody>
          ) : (
            <ol className="divide-y">
              {[...job.pipelineStages].sort((a, b) => a.orderIndex - b.orderIndex).map((stage, index) => (
                <li key={stage.id} className="flex gap-3 px-4 py-2.5 text-sm">
                  <span className="tabular text-muted-foreground">{index + 1}.</span>
                  <span>{stage.name}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {isAdmin && job.status === 'ARCHIVED' && (
        <Card className="border-danger/30">
          <CardHeader
            title="Delete job"
            description="Permanently removes this job and its configuration. This cannot be undone."
            actions={<Button variant="danger-outline" onClick={() => setDeleteOpen(true)}>Delete job</Button>}
          />
        </Card>
      )}

      <Dialog open={deleteOpen} onOpenChange={(open) => { setDeleteOpen(open); if (!open) setConfirmTitle(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{job.title}”?</DialogTitle>
            <DialogDescription>This permanently removes the job. Type its title to confirm.</DialogDescription>
          </DialogHeader>
          <Field label="Job title" htmlFor="confirm-title">
            <Input id="confirm-title" value={confirmTitle} onChange={(e) => setConfirmTitle(e.target.value)} autoComplete="off" />
          </Field>
          <DialogFooter>
            <Button onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={remove.isPending} disabled={confirmTitle !== job.title} onClick={() => remove.mutate()}>Delete permanently</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
