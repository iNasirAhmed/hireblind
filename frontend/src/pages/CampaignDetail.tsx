import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Briefcase, Building2, Columns3, ExternalLink, Link2, ListChecks, MapPin, Pencil, RefreshCw, ShieldAlert, Users, X } from 'lucide-react';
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
import { Avatar, Score, StageBadge, Reference, RelativeDate } from '@/components/ui/candidate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Callout, Card, CardBody, CardHeader, DescriptionList, EmptyState, ErrorState, LoadingRows, PageHeader, Skeleton, SubHeading } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { RejectDialog } from '@/components/hiring/RejectDialog';
import { JobInsights } from '@/components/hiring/JobInsights';
import { InterviewBoard } from '@/components/hiring/InterviewBoard';
import { Checkbox } from '@/components/ui/checkbox';
import { Prose } from '@/components/ui/prose';
import { cn } from '@/lib/utils';

type Tab = 'candidates' | 'pipeline' | 'interviews' | 'insights' | 'details';

/** How many candidates can be put side by side. */
const COMPARE_LIMIT = 3;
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
  // Candidates ticked for comparison, and the card being dragged on the pipeline board.
  const [selected, setSelected] = useState<string[]>([]);
  const [dragging, setDragging] = useState<Submission | null>(null);
  const [rescoreOpen, setRescoreOpen] = useState(false);
  const queryClient = useQueryClient();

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
  const reject = useAction<{ submissionId: string; reason: string; notify: boolean }>({
    run: ({ submissionId, reason, notify }) => api.post(`/submissions/${submissionId}/shortlist/reject`, { reason, notifyCandidate: notify }),
    success: 'Candidate rejected.',
    invalidate: refresh,
    onDone: () => setRejecting(null),
  });
  const rescore = useAction<void, { queued: number }>({
    run: () => api.post(`/submissions/campaigns/${id}/rescore`).then((res) => res.data),
    success: (result) => `${result.queued} ${result.queued === 1 ? 'candidate' : 'candidates'} queued. Scores update over the next minute or two.`,
    failure: 'Re-scoring could not be started.',
    onDone: () => {
      setRescoreOpen(false);
      // Scoring happens in the background, so look again once it has had time to finish.
      [15_000, 45_000, 90_000].forEach((delay) => setTimeout(() => queryClient.invalidateQueries({ queryKey: ['submissions'] }), delay));
    },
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

  const toggleSelected = (candidateId: string) =>
    setSelected((current) => (current.includes(candidateId) ? current.filter((item) => item !== candidateId) : [...current, candidateId].slice(0, COMPARE_LIMIT)));

  /**
   * What dropping a card on a column does, or null when that move is not allowed. Only two
   * moves are a person's to make: onto the shortlist, and out of consideration. The backup
   * column is filled by the system, and nobody goes back to "in review".
   */
  const dropAction = (candidate: Submission, target: StageKey): (() => void) | null => {
    if (!mayDecide) return null;
    const from = stageKey(candidate);
    if (from === target || from === 'REJECTED' || from === 'HIRED') return null;
    if (target === 'PRIMARY' && from === 'SCREENED') return () => shortlist.mutate(candidate.id);
    if (target === 'PRIMARY' && from === 'BUFFER') return () => moveToPrimary.mutate(candidate.id);
    if (target === 'REJECTED') return () => setRejecting(candidate);
    return null;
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
        tabTitle={job.title}
        title={<span className="flex flex-wrap items-center gap-2.5">{job.title} <Badge tone={status.tone}>{status.label}</Badge></span>}
        meta={
          <>
            {[job.department, job.employmentType, job.locationType].filter(Boolean).map((item) => <span key={item}>{item}</span>)}
            <span>{job.totalVacancies} {job.totalVacancies === 1 ? 'vacancy' : 'vacancies'}</span>
            <span>Created {formatDate(job.createdAt)}</span>
          </>
        }
        actions={
          <>
            {applicationUrl && (
              <>
                <Button onClick={copyLink} title={`Copy the application link: ${applicationUrl}`}><Link2 /> Copy link</Button>
                <Button asChild size="icon" className="size-9" title="Open the application page">
                  <a href={applicationUrl} target="_blank" rel="noreferrer" aria-label="Open the application page"><ExternalLink /></a>
                </Button>
              </>
            )}
            {isAdmin && job.status !== 'ARCHIVED' && (
              <Button asChild><Link to={`/jobs/${job.id}/edit`}><Pencil /> Edit</Link></Button>
            )}
            {isAdmin && job.status === 'DRAFT' && (
              <Button variant="primary" loading={transition.isPending} onClick={() => transition.mutate('activate', { onSuccess: () => toast.success(TRANSITIONS.activate.done) })}>Publish job</Button>
            )}
            {isAdmin && job.status === 'ACTIVE' && <Button onClick={() => setConfirmClose(true)}>Close job</Button>}
            {isAdmin && job.status === 'CLOSED' && (
              <Button loading={transition.isPending} onClick={() => transition.mutate('archive', { onSuccess: () => toast.success(TRANSITIONS.archive.done) })}>Archive</Button>
            )}
          </>
        }
      />

      {job.status === 'DRAFT' && (
        <Callout tone="neutral" title="This job is a draft">
          Applicants cannot see it yet. {isAdmin ? 'Publish it to get an application link.' : 'An admin needs to publish it.'}
        </Callout>
      )}

      <Tabs<Tab>
        label="Job sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'candidates', label: 'Candidates', count: candidates.length },
          { value: 'pipeline', label: 'Pipeline' },
          { value: 'interviews', label: 'Interviews' },
          { value: 'insights', label: 'Insights' },
          { value: 'details', label: 'Details' },
        ]}
      />

      {tab === 'candidates' && (
        <Card>
          <CardHeader
            title="Ranked by match score"
            description="Names and contact details stay hidden until an admin reveals a candidate. Tick two or three to compare them side by side."
            actions={
              <>
                {isAdmin && candidates.some((candidate) => candidate.matchScore != null) && (
                  <Button onClick={() => setRescoreOpen(true)} title="Score everyone again against the job as it is now"><RefreshCw /> Re-score</Button>
                )}
                {mayDecide && job.status === 'CLOSED' && candidates.length > 0 && (
                  <Button loading={generate.isPending} onClick={() => generate.mutate()}>Generate shortlist</Button>
                )}
              </>
            }
          />
          {submissions.isLoading ? (
            <LoadingRows />
          ) : submissions.isError ? (
            <ErrorState message={getErrorMessage(submissions.error)} onRetry={() => submissions.refetch()} />
          ) : candidates.length === 0 ? (
            <EmptyState
              icon={<Users />}
              title="No candidates yet"
              description={job.status === 'ACTIVE' ? 'Copy the application link and share it. Candidates appear here as they apply.' : 'Candidates appear here once the job is published and people apply.'}
            />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th className="w-8"><span className="sr-only">Compare</span></Th>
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
                  <Tr key={candidate.id} interactive onClick={() => navigate(candidateRoute(candidate.id))} className={cn(selected.includes(candidate.id) && 'bg-background')}>
                    <Td onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selected.includes(candidate.id)}
                        onChange={() => toggleSelected(candidate.id)}
                        disabled={!selected.includes(candidate.id) && selected.length >= COMPARE_LIMIT}
                        label={`Compare ${candidateAlias(candidate)}`}
                      />
                    </Td>
                    <Td className="tabular text-right text-muted-foreground">{index + 1}</Td>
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
                    <Td><Score value={candidate.matchScore} /></Td>
                    <Td><StageBadge submission={candidate} /></Td>
                    <Td className="whitespace-nowrap text-muted-foreground"><RelativeDate value={candidate.receivedAt} /></Td>
                    <Td onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1.5">{rowActions(candidate)}</div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}

          {/* Appears once something is ticked, and stays in view while the list scrolls. */}
          {selected.length > 0 && (
            <div className="pointer-events-none sticky bottom-6 z-20 mt-6 flex justify-center">
              <div className="pointer-events-auto flex h-11 animate-pop items-center gap-1 rounded-full bg-foreground pl-5 pr-1.5 text-sm text-background shadow-overlay">
                <span className="tabular mr-2" role="status">{selected.length} selected</span>
                <button
                  type="button"
                  disabled={selected.length < 2}
                  onClick={() => navigate(`/jobs/${job.id}/compare?ids=${selected.join(',')}`)}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-background px-3.5 font-medium text-foreground transition-opacity disabled:opacity-50 [&_svg]:size-4"
                >
                  <Columns3 aria-hidden /> {selected.length < 2 ? 'Tick one more' : 'Compare'}
                </button>
                <button type="button" onClick={() => setSelected([])} className="flex size-8 items-center justify-center rounded-full hover:bg-background/15" aria-label="Clear selection">
                  <X className="size-4" />
                </button>
              </div>
            </div>
          )}
        </Card>
      )}

      {tab === 'insights' && <JobInsights job={job} candidates={candidates} backupSlots={backupSlots} />}

      {tab === 'interviews' && <InterviewBoard job={job} candidates={candidates} mayDecide={mayDecide} />}

      {tab === 'pipeline' && (
        submissions.isError ? (
          <Card><ErrorState message={getErrorMessage(submissions.error)} onRetry={() => submissions.refetch()} /></Card>
        ) : (
          <div className="space-y-4">
          {mayDecide && candidates.length > 0 && (
            <p className="text-sm text-muted-foreground">Drag a candidate onto Shortlisted or Rejected to move them. The same actions are in the Candidates tab.</p>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {(['SCREENED', 'PRIMARY', 'BUFFER', 'REJECTED', 'HIRED'] as StageKey[]).map((key) => {
              const inStage = byStage(key);
              const capacity = key === 'PRIMARY' ? job.totalVacancies : key === 'BUFFER' ? backupSlots : null;
              const drop = dragging ? dropAction(dragging, key) : null;
              const isSource = !!dragging && stageKey(dragging) === key;
              return (
                <section
                  key={key}
                  aria-label={STAGES[key].label}
                  onDragOver={(event) => {
                    if (!drop) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(null);
                    drop?.();
                  }}
                  className={cn(
                    'flex min-h-[220px] flex-col rounded-lg bg-background transition-[opacity,box-shadow]',
                    drop && 'ring-2 ring-inset ring-foreground/40',
                    dragging && !drop && !isSource && 'opacity-45',
                  )}
                >
                  <header className="px-3 pb-1 pt-3">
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
                    {drop && (
                      <li className="rounded-md border border-dashed border-foreground/40 px-2 py-3 text-center text-xs font-medium">
                        {key === 'REJECTED' ? 'Drop to reject' : 'Drop to shortlist'}
                      </li>
                    )}
                    {inStage.map((candidate) => {
                      const movable = mayDecide && key !== 'REJECTED' && key !== 'HIRED';
                      return (
                      <li key={candidate.id}>
                        <Link
                          to={candidateRoute(candidate.id)}
                          draggable={movable}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move';
                            event.dataTransfer.setData('text/plain', candidateAlias(candidate));
                            setDragging(candidate);
                          }}
                          onDragEnd={() => setDragging(null)}
                          className={cn(
                            'block rounded-md border bg-card p-2.5 hover:border-foreground/30',
                            movable && 'cursor-grab active:cursor-grabbing',
                            dragging?.id === candidate.id && 'opacity-40',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm"><Reference submission={candidate} compact /></span>
                            {candidate.flaggedSuspicious && <ShieldAlert className="size-3.5 shrink-0 text-warning" aria-label="Flagged for review" />}
                          </div>
                          <Score value={candidate.matchScore} className="mt-1.5" />
                          {key === 'PRIMARY' && candidate.currentStageName && (
                            <span className="mt-1.5 block truncate text-xs text-muted-foreground">Interviewing: {candidate.currentStageName}</span>
                          )}
                        </Link>
                      </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          </div>
        )
      )}

      {tab === 'details' && <JobDetails job={job} backupSlots={backupSlots} isAdmin={isAdmin} />}

      <Dialog open={rescoreOpen} onOpenChange={setRescoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Score these candidates again?</DialogTitle>
            <DialogDescription>
              Every scored candidate is matched again against the job as it is now. Use this after changing the description or the required skills. Stages, notes and interview feedback are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setRescoreOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={rescore.isPending} onClick={() => rescore.mutate()}>Re-score candidates</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectDialog
        open={!!rejecting}
        candidate={rejecting ? candidateAlias(rejecting) : ''}
        pending={reject.isPending}
        onCancel={() => setRejecting(null)}
        onConfirm={(reason, notify) => rejecting && reject.mutate({ submissionId: rejecting.id, reason, notify })}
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
              { label: 'Department', value: job.department || '—', icon: <Building2 /> },
              { label: 'Employment', value: job.employmentType || '—', icon: <Briefcase /> },
              { label: 'Location', value: job.locationType || '—', icon: <MapPin /> },
              { label: 'Shortlist size', value: `${job.totalVacancies} + ${backupSlots} backup`, icon: <ListChecks /> },
            ]}
          />
          <div>
            <SubHeading>Description</SubHeading>
            {job.description ? <Prose text={job.description} className="mt-2 text-sm" /> : <p className="mt-1.5 text-sm text-muted-foreground">No description provided.</p>}
          </div>
          <div>
            <SubHeading>Required skills</SubHeading>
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

      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <Card>
          <CardHeader title="Application questions" description="Asked on the public application form." />
          {job.screeningQuestions.length === 0 ? (
            <CardBody><p className="text-sm text-muted-foreground">No additional questions.</p></CardBody>
          ) : (
            <ol className="divide-y">
              {job.screeningQuestions.map((question, index) => (
                <li key={question.id} className="flex gap-3 py-3 text-sm">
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
                <li key={stage.id} className="flex gap-3 py-3 text-sm">
                  <span className="tabular text-muted-foreground">{index + 1}.</span>
                  <span>{stage.name}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {isAdmin && job.status === 'ARCHIVED' && (
        <Card>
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
