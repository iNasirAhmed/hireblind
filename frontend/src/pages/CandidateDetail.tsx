import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Download, ExternalLink, Eye, Lock, Minus, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { canDecide, hasAdminPrivileges } from '@/lib/roles';
import { useCampaign } from '@/lib/queries';
import { useAction } from '@/lib/useAction';
import { STAGES, candidateAlias, formatDate, formatDateTime, hostLabel, jobRoute, processingStatus, sentenceCase, stageKey } from '@/lib/display';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { CandidateNote, CandidateProfile, CandidateScore, Submission } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/input';
import { Avatar, StageBadge } from '@/components/ui/candidate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Callout, Card, CardBody, CardHeader, DescriptionList, EmptyState, ErrorState, PageHeader, Skeleton, SubHeading } from '@/components/ui/page';
import { PlatformIcon } from '@/components/ui/platform-icon';
import { toast } from '@/components/ui/toast';
import { RejectDialog } from '@/components/hiring/RejectDialog';
import { cn } from '@/lib/utils';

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
    onDone: () => setRevealOpen(false),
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
  const reject = useAction<string>({
    run: (reason) => api.post(`/submissions/${id}/shortlist/reject`, { reason }),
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

  if (submission.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading candidate">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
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
  const scoreValue = score.data?.scoreValue ?? candidate.matchScore ?? null;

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
        title={revealed ? candidate.candidateName : alias}
        meta={
          <>
            {revealed && <span>Reviewed as {alias}</span>}
            <span>Received {formatDate(candidate.receivedAt)}</span>
            <Badge tone={status.tone}>{status.label}</Badge>
            <StageBadge submission={candidate} />
          </>
        }
      />

      {candidate.flaggedSuspicious && (
        <Callout tone="warning" icon={<ShieldAlert />} title="This application was flagged">
          Text that looked like an attempt to manipulate automated scoring was found and removed before scoring. Review the result with care.
          {isAdmin && candidate.flagReason && <span className="mt-1 block font-mono text-xs">{sentenceCase(candidate.flagReason.split(',')[0])}</span>}
        </Callout>
      )}
      {candidate.processingStatus === 'FAILED' && (
        <Callout tone="danger" title="This application could not be processed">It has no profile or score. The original submission is still stored.</Callout>
      )}
      {candidate.processingStatus === 'RECEIVED' && (
        <Callout tone="neutral" title="Not scored yet">This application has been received but has not been analysed, so no profile or match score is available.</Callout>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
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
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6">{profile.data?.experienceSummary || 'No summary available.'}</p>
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

          {links.length > 0 && (
            <Card>
              <CardHeader title="Profiles and links" description={revealed ? 'Found in the application.' : 'These can identify the candidate, so they open only after a reveal.'} />
              <ul className="divide-y">
                {links.map((link, index) => {
                  const locked = !revealed || link.url === '[REDACTED]';
                  return (
                    <li key={`${link.platform}-${index}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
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

          {mayDecide && (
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

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Identity" />
            <CardBody>
              {revealed ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={candidate.candidateName} size="lg" />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{candidate.candidateName}</p>
                      <a href={`mailto:${candidate.candidateEmail}`} className="block truncate text-sm text-brand hover:underline">{candidate.candidateEmail}</a>
                      {candidate.phone && <p className="text-sm text-muted-foreground">{candidate.phone}</p>}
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
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Match" description={job.data ? `Against ${job.data.title}` : undefined} />
            <CardBody className="space-y-4">
              {score.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : scoreValue == null ? (
                <p className="text-sm text-muted-foreground">No match score. {candidate.campaignId ? 'This application has not been scored.' : 'This application was not matched to a job.'}</p>
              ) : (
                <>
                  <div>
                    <p className="tabular text-4xl font-semibold tracking-tight">
                      {Math.round(scoreValue)}<span className="text-lg font-normal text-muted-foreground"> / 100</span>
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.max(0, Math.min(100, scoreValue))}%` }} />
                    </div>
                  </div>
                  {score.data?.summaryReason && <p className="text-sm leading-6">{score.data.summaryReason}</p>}
                  <SkillList title="Matched" skills={score.data?.matchedSkills} matched />
                  <SkillList title="Missing" skills={score.data?.missingSkills} />
                  {score.data?.explainabilityTags && score.data.explainabilityTags.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5 border-t pt-3">
                      {score.data.explainabilityTags.map((tag) => <li key={tag}><Badge>{sentenceCase(tag)}</Badge></li>)}
                    </ul>
                  )}
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Decision" />
            <CardBody className="space-y-3">
              <p className="text-sm">
                <span className="font-medium">{STAGES[stage].label}.</span>{' '}
                <span className="text-muted-foreground">{STAGES[stage].description}.</span>
              </p>
              {!mayDecide ? (
                <p className="text-xs text-muted-foreground">Your role can view candidates but not change their stage.</p>
              ) : stage === 'REJECTED' ? null : (
                <div className="flex flex-col gap-2">
                  {stage === 'SCREENED' && (
                    candidate.campaignId ? (
                      <Button variant="primary" loading={shortlist.isPending} onClick={() => shortlist.mutate()}>Add to shortlist</Button>
                    ) : (
                      <p className="text-xs text-muted-foreground">This candidate is not matched to a job, so they cannot be shortlisted.</p>
                    )
                  )}
                  {stage === 'BUFFER' && (
                    <Button variant="primary" loading={moveToPrimary.isPending} onClick={() => moveToPrimary.mutate()}>Move to shortlist</Button>
                  )}
                  <Button variant="danger-outline" onClick={() => setRejectOpen(true)}>Reject</Button>
                </div>
              )}
            </CardBody>
          </Card>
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

      <RejectDialog open={rejectOpen} candidate={alias} pending={reject.isPending} onCancel={() => setRejectOpen(false)} onConfirm={(reason) => reject.mutate(reason)} />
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
      <SubHeading>{title} skills</SubHeading>
      {skills && skills.length > 0 ? (
        <ul className="mt-1.5 space-y-1">
          {skills.map((skill) => (
            <li key={skill} className="flex items-center gap-2 text-sm">
              {matched ? <Check className="size-3.5 shrink-0 text-success" aria-hidden /> : <Minus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
              <span className={cn(!matched && 'text-muted-foreground')}>{skill}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-muted-foreground">None</p>
      )}
    </div>
  );
}
