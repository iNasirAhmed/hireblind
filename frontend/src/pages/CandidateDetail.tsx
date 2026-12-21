import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, ChevronUp, Download, ExternalLink, Eye, Lock, Minus, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { canDecide, hasAdminPrivileges } from '@/lib/roles';
import { useCampaign, useSubmissions } from '@/lib/queries';
import { useHotkeys } from '@/lib/useHotkeys';
import { useCountUp } from '@/lib/motion';
import { useAction } from '@/lib/useAction';
import { STAGES, candidateAlias, candidateRoute, formatRelativeDay, formatDateTime, hostLabel, jobRoute, processingStatus, sentenceCase, stageKey } from '@/lib/display';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { CandidateAnswer, CandidateNote, CandidateProfile, CandidateScore, Submission } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/input';
import { Avatar, StageBadge } from '@/components/ui/candidate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Callout, Card, CardBody, CardHeader, DescriptionList, EmptyState, ErrorState, PageHeader, Skeleton, SubHeading } from '@/components/ui/page';
import { PlatformIcon } from '@/components/ui/platform-icon';
import { Tabs } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import { Kbd } from '@/components/ui/kbd';
import { RejectDialog } from '@/components/hiring/RejectDialog';
import { InterviewPanel } from '@/components/hiring/InterviewPanel';
import { Field, Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type View = 'profile' | 'interviews' | 'notes';

interface ProfileLink {
  platform: string;
  url: string;
}

function parseLinks(json?: string | null): ProfileLink[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ProfileLink =>
        typeof item === 'object' && item !== null && typeof (item as ProfileLink).platform === 'string' && typeof (item as ProfileLink).url === 'string'
    );
  } catch {
    return [];
  }
}

export default function CandidateDetail() {
  const { id } = useParams();
  const role = useAuthStore((state) => state.user?.role);
  const isAdmin = hasAdminPrivileges(role);
  const mayDecide = canDecide(role);

  const [revealOpen, setRevealOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // Which part of the page is open. Until the person chooses, it follows where the candidate is.
  const [chosenView, setChosenView] = useState<View | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseConfirm, setEraseConfirm] = useState('');
  // True only for a reveal made on this visit, so the reveal animation never replays on a reload.
  const [justRevealed, setJustRevealed] = useState(false);
  const navigate = useNavigate();
  const [note, setNote] = useState('');

  const submission = useQuery<Submission>({
    queryKey: ['submission', id],
    queryFn: () => api.get(`/submissions/${id}`).then((res) => res.data),
  });
  const candidate = submission.data;
  const job = useCampaign(candidate?.campaignId ?? undefined);

  const profile = useQuery<CandidateProfile>({
    queryKey: ['submission', id, 'profile'],
    queryFn: () => api.get(`/submissions/${id}/profile`).then((res) => res.data),
    enabled: !!candidate?.currentProfileId,
  });
  const score = useQuery<CandidateScore>({
    queryKey: ['submission', id, 'score'],
    queryFn: () => api.get(`/submissions/${id}/score`).then((res) => res.data),
    enabled: !!candidate?.currentScoreId,
  });
  const answers = useQuery<CandidateAnswer[]>({
    queryKey: ['submission', id, 'answers'],
    queryFn: () => api.get(`/submissions/${id}/answers`).then((res) => res.data),
    enabled: !!candidate,
  });
  const notes = useQuery<CandidateNote[]>({
    queryKey: ['submission', id, 'notes'],
    queryFn: () => api.get(`/submissions/${id}/notes`).then((res) => res.data),
    enabled: !!candidate && mayDecide,
  });

  const refresh = [['submission', id], ['submissions']];
  const reveal = useAction({
    run: () => api.post(`/submissions/${id}/reveal`),
    success: 'Identity revealed. This was recorded in the audit log.',
    invalidate: refresh,
    onDone: () => {
      setRevealOpen(false);
      setJustRevealed(true);
    },
  });
  const shortlist = useAction({
    run: () => api.post(`/submissions/${id}/shortlist`, null, { params: { campaignId: candidate?.campaignId } }),
    success: 'Candidate shortlisted.',
    invalidate: refresh,
  });
  const moveToPrimary = useAction({
    run: () => api.post(`/submissions/${id}/${isAdmin ? 'promote' : 'shortlist/approve-buffer'}`),
    success: 'Candidate moved to the shortlist.',
    invalidate: refresh,
  });
  const erase = useAction({
    run: () => api.delete(`/submissions/${id}`),
    success: 'The candidate\'s data was erased.',
    failure: 'The data could not be erased.',
    invalidate: [['submissions'], ['submission-stats']],
    onDone: () => navigate(candidate?.campaignId ? jobRoute(candidate.campaignId) : '/candidates', { replace: true }),
  });
  const reject = useAction<{ reason: string; notify: boolean }>({
    run: ({ reason, notify }) => api.post(`/submissions/${id}/shortlist/reject`, { reason, notifyCandidate: notify }),
    success: 'Candidate rejected.',
    invalidate: refresh,
    onDone: () => setRejectOpen(false),
  });
  const addNote = useAction<string>({
    run: (content) => api.post(`/submissions/${id}/notes`, { content }),
    success: 'Note added.',
    invalidate: [['submission', id, 'notes']],
    onDone: () => setNote(''),
  });

  // The candidates for the same job, best match first: the order a reviewer works through them.
  const everyone = useSubmissions();
  const ranked = useMemo(
    () =>
      (everyone.data ?? [])
        .filter((item) => (item.campaignId ?? null) === (candidate?.campaignId ?? null))
        .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1)),
    [everyone.data, candidate?.campaignId],
  );
  const position = ranked.findIndex((item) => item.id === id);
  const previous = position > 0 ? ranked[position - 1] : undefined;
  const following = position >= 0 ? ranked[position + 1] : undefined;

  const scoreValue = score.data?.scoreValue ?? candidate?.matchScore ?? null;
  const shownScore = useCountUp(scoreValue) ?? 0;
  const currentStage = candidate ? stageKey(candidate) : null;

  useHotkeys({
    j: following && (() => navigate(candidateRoute(following.id))),
    k: previous && (() => navigate(candidateRoute(previous.id))),
    s:
      mayDecide &&
      (currentStage === 'SCREENED' && candidate?.campaignId
        ? () => shortlist.mutate()
        : currentStage === 'BUFFER'
          ? () => moveToPrimary.mutate()
          : undefined),
    r: mayDecide && currentStage !== null && currentStage !== 'REJECTED' && currentStage !== 'HIRED' && (() => setRejectOpen(true)),
    '?': () => setHelpOpen(true),
  });

  if (submission.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading candidate">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }
  if (submission.isError || !candidate) {
    return (
      <Card>
        {getErrorStatus(submission.error) === 404 ? (
          <EmptyState title="Candidate not found" description="They may belong to another workspace." action={<Button asChild><Link to="/candidates">Back to candidates</Link></Button>} />
        ) : (
          <ErrorState message={getErrorMessage(submission.error)} onRetry={() => submission.refetch()} />
        )}
      </Card>
    );
  }

  const alias = candidateAlias(candidate);
  // The API only returns these fields to an owner/admin after a reveal.
  const revealed = candidate.processingStatus === 'REVEALED' && !!candidate.candidateName;
  const status = processingStatus(candidate.processingStatus);
  const stage = stageKey(candidate);
  const links = parseLinks(candidate.extractedUrlsJson);

  // The page is split into parts so a long record does not become one long scroll.
  const interviewing = (stage === 'PRIMARY' || stage === 'HIRED') && !!candidate.campaignId;
  const views: { value: View; label: string; count?: number }[] = [
    { value: 'profile', label: 'Profile' },
    ...(interviewing ? [{ value: 'interviews' as const, label: 'Interviews' }] : []),
    ...(mayDecide ? [{ value: 'notes' as const, label: 'Notes', count: notes.data?.length || undefined }] : []),
  ];
  const preferred: View = interviewing && candidate.currentStageId ? 'interviews' : 'profile';
  const view = views.some((item) => item.value === chosenView) ? chosenView! : preferred;

  // The one action that moves this candidate forward, used in the side panel and in the phone bar.
  const advance =
    !mayDecide ? null
    : stage === 'SCREENED' && candidate.campaignId ? <Button variant="primary" className="flex-1" loading={shortlist.isPending} onClick={() => shortlist.mutate()}>Add to shortlist</Button>
    : stage === 'BUFFER' ? <Button variant="primary" className="flex-1" loading={moveToPrimary.isPending} onClick={() => moveToPrimary.mutate()}>Move to shortlist</Button>
    : null;
  const canReject = mayDecide && stage !== 'REJECTED' && stage !== 'HIRED';

  const downloadResume = async () => {
    try {
      const res = await api.get(`/submissions/${id}/resume`, { responseType: 'blob' });
      const filename = /filename="?([^";]+)"?/.exec(res.headers['content-disposition'] ?? '')?.[1] ?? 'resume';
      const url = URL.createObjectURL(res.data as Blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(getErrorMessage(error, 'The resume could not be downloaded.'));
    }
  };

  return (
    <>
      <PageHeader
        crumbs={
          candidate.campaignId
            ? [{ label: 'Jobs', to: '/jobs' }, { label: job.data?.title ?? 'Job', to: jobRoute(candidate.campaignId) }, { label: alias }]
            : [{ label: 'Candidates', to: '/candidates' }, { label: alias }]
        }
        tabTitle={revealed ? candidate.candidateName ?? alias : alias}
        title={revealed && justRevealed ? <span className="inline-block animate-rise">{candidate.candidateName}</span> : revealed ? candidate.candidateName : alias}
        actions={
          ranked.length > 1 && position >= 0 && (
            <div className="flex items-center gap-1.5">
              <span className="tabular mr-1 text-sm text-muted-foreground">{position + 1} of {ranked.length}</span>
              <Button size="icon" disabled={!previous} onClick={() => previous && navigate(candidateRoute(previous.id))} aria-label="Previous candidate" title="Previous candidate (K)"><ChevronUp /></Button>
              <Button size="icon" disabled={!following} onClick={() => following && navigate(candidateRoute(following.id))} aria-label="Next candidate" title="Next candidate (J)"><ChevronDown /></Button>
            </div>
          )
        }
        meta={
          <>
            {revealed && <span>Reviewed as {alias}</span>}
            <span title={formatDateTime(candidate.receivedAt)}>Received {formatRelativeDay(candidate.receivedAt).replace(/^[TY]/, (c) => c.toLowerCase())}</span>
            {/* "Scored" is the ordinary state, so it is not worth a badge; anything else is. */}
            {candidate.processingStatus !== 'COMPLETED' && <Badge tone={status.tone}>{status.label}</Badge>}
            <StageBadge submission={candidate} />
            {candidate.flaggedSuspicious && <Badge tone="warning"><ShieldAlert aria-hidden /> Flagged</Badge>}
          </>
        }
      />

      {candidate.flaggedSuspicious && (
        <Callout tone="warning" icon={<ShieldAlert />} title="Read this score with care">
          The application contained text that looked like an attempt to steer the automated scoring. It was removed before the candidate was scored, so the score reflects the rest of the application.
          {isAdmin && candidate.flagReason && (
            <span className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs">What was found</span>
              <Badge>{sentenceCase(candidate.flagReason.split(',')[0])}</Badge>
            </span>
          )}
        </Callout>
      )}
      {candidate.processingStatus === 'FAILED' && (
        <Callout tone="danger" title="This application could not be processed">It has no profile or score. The original submission is still stored.</Callout>
      )}
      {candidate.processingStatus === 'RECEIVED' && (
        <Callout tone="neutral" title="Not scored yet">This application has been received but has not been analysed, so no profile or match score is available.</Callout>
      )}

      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-12">
          {/* The match comes first: it is the reason a reviewer opened this page. */}
          <section aria-labelledby="match-heading">
            <h2 id="match-heading" className="sr-only">Match</h2>
            {score.isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : scoreValue == null ? (
              <p className="text-sm text-muted-foreground">No match score. {candidate.campaignId ? 'This application has not been scored.' : 'This application was not matched to a job.'}</p>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col gap-x-10 gap-y-4 sm:flex-row sm:items-start">
                  <div className="shrink-0 sm:w-36">
                    <p className="tabular font-serif text-6xl leading-none tracking-tight">{Math.round(shownScore)}</p>
                    <div className="mt-4 h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.max(0, Math.min(100, shownScore))}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">Match out of 100{job.data ? ` for ${job.data.title}` : ''}</p>
                  </div>
                  {score.data?.summaryReason && <p className="text-md leading-7">{score.data.summaryReason}</p>}
                </div>
                <div className="grid gap-6 sm:grid-cols-2">
                  <SkillList title="Matched" skills={score.data?.matchedSkills} matched />
                  <SkillList title="Missing" skills={score.data?.missingSkills} />
                </div>
                {score.data?.explainabilityTags && score.data.explainabilityTags.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {score.data.explainabilityTags.map((tag) => <li key={tag}><Badge>{sentenceCase(tag)}</Badge></li>)}
                  </ul>
                )}
              </div>
            )}
          </section>

          {views.length > 1 && <Tabs<View> label="Candidate sections" value={view} onChange={setChosenView} items={views} />}

          {view === 'interviews' && (
            <InterviewPanel candidate={candidate} job={job.data} mayDecide={mayDecide} isAdmin={isAdmin} />
          )}

          {view === 'profile' && (
          <>
          <Card>
            <CardHeader title="Background" description="Extracted from the application. Details that could identify the candidate are withheld." />
            <CardBody className="space-y-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Years of experience', value: candidate.yearsOfExperience != null ? `${candidate.yearsOfExperience} ${candidate.yearsOfExperience === 1 ? 'year' : 'years'}` : '—' },
                  { label: 'Current role', value: candidate.currentJobRole || '—' },
                  { label: 'Current employer', value: revealed ? candidate.currentCompany || '—' : <Hidden /> },
                ]}
              />
              <div>
                <SubHeading>Professional summary</SubHeading>
                {profile.isLoading ? <Skeleton className="mt-2 h-20 w-full" /> : (
                  <p className="mt-1.5 max-w-prose whitespace-pre-wrap text-sm leading-7">{profile.data?.experienceSummary || 'No summary available.'}</p>
                )}
              </div>
              <div>
                <SubHeading>Education</SubHeading>
                {profile.isLoading ? <Skeleton className="mt-2 h-10 w-full" /> : (
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6">{profile.data?.educationSummaryRedacted || 'No summary available.'}</p>
                )}
              </div>
            </CardBody>
          </Card>

          {answers.data && answers.data.length > 0 && (
            <Card>
              <CardHeader title="Application answers" description="What the candidate wrote on the application form." />
              <dl className="divide-y">
                {answers.data.map((answer) => (
                  <div key={answer.questionId} className="py-4">
                    <dt className="text-sm text-muted-foreground">
                      {job.data?.screeningQuestions.find((question) => question.id === answer.questionId)?.questionText ?? 'Question'}
                    </dt>
                    <dd className="mt-1.5 max-w-prose whitespace-pre-wrap text-sm leading-7">{answer.answerText?.trim() || <span className="text-muted-foreground">No answer</span>}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}

          {links.length > 0 && (
            <Card>
              <CardHeader title="Profiles and links" description={revealed ? 'Found in the application.' : 'These can identify the candidate, so they open only after a reveal.'} />
              <ul className="divide-y">
                {links.map((link, index) => {
                  const locked = !revealed || link.url === '[REDACTED]';
                  return (
                    <li key={`${link.platform}-${index}`} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="flex items-center gap-2.5 font-medium">
                        <PlatformIcon platform={link.platform} />
                        {link.platform}
                      </span>
                      {locked ? (
                        <Hidden />
                      ) : (
                        <a href={/^https?:\/\//i.test(link.url) ? link.url : `https://${link.url}`} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 truncate text-brand hover:underline">
                          {hostLabel(link.url)} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          </>
          )}

          {view === 'notes' && (
            <Card>
              <CardHeader title="Notes" description="Visible to your hiring team only." />
              <CardBody className="space-y-4">
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (note.trim()) addNote.mutate(note.trim());
                  }}
                >
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for your team" aria-label="New note" maxLength={5000} />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={addNote.isPending} disabled={!note.trim()}>Add note</Button>
                  </div>
                </form>
                {notes.isLoading ? (
                  <Skeleton className="h-14 w-full" />
                ) : notes.isError ? (
                  <p className="text-sm text-danger">{getErrorMessage(notes.error, 'Notes could not be loaded.')}</p>
                ) : notes.data && notes.data.length > 0 ? (
                  <ul className="space-y-3">
                    {notes.data.map((item) => (
                      <li key={item.id} className="flex gap-2.5">
                        <Avatar name={item.authorEmail} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">{item.authorEmail || 'Team member'}</span> · {formatDateTime(item.createdAt)}
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap text-sm leading-6">{item.content}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No notes yet.</p>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-8 lg:self-start">
          <section className="rounded-lg bg-background p-5" aria-labelledby="identity-heading">
            <h2 id="identity-heading" className="text-sm font-medium text-muted-foreground">Identity</h2>
            <div className="mt-4">
              {revealed ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="relative flex overflow-hidden rounded-full">
                      <Avatar name={candidate.candidateName} size="lg" />
                      {/* The bar that covered this person leaves, once, at the moment of the reveal. */}
                      {justRevealed && <span className="hb-bar-leaving absolute left-[14%] top-[39%] h-[22%] w-[72%] rounded-full bg-foreground" aria-hidden />}
                    </span>
                    <div className={cn('min-w-0', justRevealed && '[&>*]:animate-rise')}>
                      <p className="truncate font-medium [animation-delay:250ms]">{candidate.candidateName}</p>
                      <a href={`mailto:${candidate.candidateEmail}`} className="block truncate text-sm text-brand [animation-delay:350ms] hover:underline">{candidate.candidateEmail}</a>
                      {candidate.phone && <p className="text-sm text-muted-foreground [animation-delay:450ms]">{candidate.phone}</p>}
                    </div>
                  </div>
                  {candidate.hasResumeFile ? (
                    <Button className="w-full" onClick={downloadResume}><Download /> Download resume</Button>
                  ) : candidate.resumeUrl ? (
                    <Button className="w-full" asChild>
                      <a href={candidate.resumeUrl} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink /> Open resume link</a>
                    </Button>
                  ) : null}
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Eye className="size-3.5" aria-hidden /> Revealed. Each reveal and download is in the audit log.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar hidden size="lg" />
                    <div>
                      <p className="font-medium">Hidden</p>
                      <p className="text-sm text-muted-foreground">Name, contact details and resume</p>
                    </div>
                  </div>
                  {candidate.processingStatus === 'REVEALED' ? (
                    <p className="text-xs text-muted-foreground">An admin has revealed this candidate. Your role does not include identity details.</p>
                  ) : isAdmin ? (
                    <Button variant="primary" className="w-full" onClick={() => setRevealOpen(true)}><Eye /> Reveal identity</Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">Only an owner or admin can reveal a candidate's identity.</p>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-lg bg-background p-5" aria-labelledby="decision-heading">
            <h2 id="decision-heading" className="text-sm font-medium text-muted-foreground">Decision</h2>
            <div className="mt-4 space-y-3">
              <p className="text-sm">
                <span className="font-medium">{STAGES[stage].label}.</span>{' '}
                <span className="text-muted-foreground">{STAGES[stage].description}.</span>
              </p>
              {stage === 'REJECTED' && candidate.rejectionReason && (
                <p className="text-sm leading-6">
                  <span className="block text-xs text-muted-foreground">Reason given{candidate.rejectedAt ? `, ${formatRelativeDay(candidate.rejectedAt).toLowerCase()}` : ''}</span>
                  {candidate.rejectionReason}
                </p>
              )}
              {stage === 'PRIMARY' && candidate.currentStageName && (
                <p className="text-sm text-muted-foreground">Interviewing: <span className="font-medium text-foreground">{candidate.currentStageName}</span></p>
              )}
              {!mayDecide ? (
                <p className="text-xs text-muted-foreground">Your role can view candidates and give interview feedback, but not change their stage.</p>
              ) : stage === 'REJECTED' || stage === 'HIRED' ? null : (
                <div className="flex flex-col gap-2">
                  {advance}
                  {stage === 'SCREENED' && !candidate.campaignId && (
                    <p className="text-xs text-muted-foreground">This candidate is not matched to a job, so they cannot be shortlisted.</p>
                  )}
                  <Button variant="danger-outline" onClick={() => setRejectOpen(true)}>Reject</Button>
                </div>
              )}
            </div>
          </section>

          {isAdmin && (
            <button
              type="button"
              onClick={() => { setEraseConfirm(''); setEraseOpen(true); }}
              className="flex items-center gap-2 px-1 text-sm text-muted-foreground hover:text-danger"
            >
              <Trash2 className="size-4" aria-hidden /> Erase this candidate's data
            </button>
          )}
        </aside>
      </div>

      <Dialog open={revealOpen} onOpenChange={setRevealOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reveal this candidate's identity?</DialogTitle>
            <DialogDescription>
              You will see their name, contact details and resume. The reveal is permanent, is recorded in the audit log under your account, and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setRevealOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={reveal.isPending} onClick={() => reveal.mutate()}>Reveal identity</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
        Press <Kbd>?</Kbd> for keyboard shortcuts
      </p>

      {/* On a phone the side panel ends up below everything else, so the decision stays pinned to the bottom of the screen. */}
      {canReject && (
        <>
          <div className="h-16 lg:hidden" aria-hidden />
          <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t bg-card px-4 py-3 lg:hidden">
            {advance}
            <Button variant="danger-outline" className="flex-1" onClick={() => setRejectOpen(true)}>Reject</Button>
          </div>
        </>
      )}

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>Work through a job's candidates without leaving the keyboard.</DialogDescription>
          </DialogHeader>
          <dl className="divide-y text-sm">
            {[
              ['J', 'Next candidate'],
              ['K', 'Previous candidate'],
              ['S', 'Add to shortlist, or move up from backup'],
              ['R', 'Reject'],
              ['?', 'Show this list'],
            ].map(([key, action]) => (
              <div key={key} className="flex items-center justify-between py-2.5">
                <dt>{action}</dt>
                <dd><Kbd>{key}</Kbd></dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>

      <Dialog open={eraseOpen} onOpenChange={setEraseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Erase everything held about {alias}?</DialogTitle>
            <DialogDescription>
              Their application, resume, answers, score, notes and interview feedback are deleted for good. Use this when a candidate asks for their data to be removed. The audit log keeps a record that an erasure happened, without their details.
            </DialogDescription>
          </DialogHeader>
          <Field label={`Type ${alias.split(' ').pop()} to confirm`} htmlFor="erase-confirm">
            <Input id="erase-confirm" value={eraseConfirm} onChange={(e) => setEraseConfirm(e.target.value)} autoComplete="off" />
          </Field>
          <DialogFooter>
            <Button onClick={() => setEraseOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={erase.isPending} disabled={eraseConfirm.trim().toUpperCase() !== alias.split(' ').pop()?.toUpperCase()} onClick={() => erase.mutate()}>Erase data</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectDialog open={rejectOpen} candidate={alias} pending={reject.isPending} onCancel={() => setRejectOpen(false)} onConfirm={(reason, notify) => reject.mutate({ reason, notify })} />
    </>
  );
}

function Hidden() {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <Lock className="size-3.5" aria-hidden /> Hidden until reveal
    </span>
  );
}

function SkillList({ title, skills, matched = false }: { title: string; skills?: string[]; matched?: boolean }) {
  return (
    <div>
      <h3 className="text-sm text-muted-foreground">{title} skills</h3>
      {skills && skills.length > 0 ? (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <li
              key={skill}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-sm',
                matched ? 'border-transparent bg-muted text-foreground' : 'border-dashed text-muted-foreground'
              )}
            >
              {matched ? <Check className="size-3.5 shrink-0 text-success" aria-hidden /> : <Minus className="size-3.5 shrink-0" aria-hidden />}
              {skill}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">None</p>
      )}
    </div>
  );
}
