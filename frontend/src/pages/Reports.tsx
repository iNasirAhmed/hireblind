import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useSubmissions } from '@/lib/queries';
import { candidateRoute, formatDateTime, stageKey, type StageKey } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import type { AuditEvent } from '@/lib/types';
import { Reference } from '@/components/ui/candidate';
import { Card, CardBody, CardHeader, EmptyState, ErrorState, LoadingRows, PageHeader, Stat } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';

const LIMIT = 500;
/** Decisions a person takes while screening. Hiring is left out: by then the name is meant to be known. */
const SCREENING_DECISIONS = new Set(['CANDIDATE_SHORTLISTED_MANUAL', 'CANDIDATE_REJECTED', 'CANDIDATE_APPROVED_TO_PRIMARY', 'BUFFER_PROMOTED_TO_PRIMARY']);

const OUTCOMES: { key: StageKey; label: string }[] = [
  { key: 'HIRED', label: 'Hired' },
  { key: 'PRIMARY', label: 'Shortlisted' },
  { key: 'BUFFER', label: 'Backup' },
  { key: 'SCREENED', label: 'In review' },
  { key: 'REJECTED', label: 'Rejected' },
];

/**
 * Whether screening really was blind, measured from what happened: each shortlist or reject
 * decision is checked against the audit log to see if that candidate's identity had already
 * been revealed. Nothing here is estimated.
 */
export default function Reports() {
  const submissions = useSubmissions();
  const events = useQuery<AuditEvent[]>({
    queryKey: ['audit-events'],
    queryFn: () => api.get('/audit/events', { params: { limit: LIMIT } }).then((res) => res.data),
  });

  const report = useMemo(() => {
    const all = events.data ?? [];
    const candidates = submissions.data ?? [];
    const at = (event: AuditEvent) => new Date(event.timestamp).getTime();

    // The first time each candidate's identity was revealed, and their first screening decision.
    const firstReveal = new Map<string, AuditEvent>();
    const firstDecision = new Map<string, number>();
    for (const event of all) {
      if (event.actionType === 'IDENTITY_REVEALED') {
        const known = firstReveal.get(event.entityId);
        if (!known || at(event) < at(known)) firstReveal.set(event.entityId, event);
      }
      if (SCREENING_DECISIONS.has(event.actionType)) {
        firstDecision.set(event.entityId, Math.min(firstDecision.get(event.entityId) ?? Infinity, at(event)));
      }
    }

    const decisions = all.filter((event) => SCREENING_DECISIONS.has(event.actionType) && event.actorType === 'USER');
    const blind = decisions.filter((event) => {
      const reveal = firstReveal.get(event.entityId);
      return !reveal || at(reveal) > at(event);
    });
    // A reveal with no decision before it: the name was seen while the candidate was still being screened.
    const early = [...firstReveal.values()]
      .filter((reveal) => !(firstDecision.get(reveal.entityId)! < at(reveal)))
      .sort((a, b) => at(b) - at(a));

    const byOutcome = OUTCOMES.map(({ key, label }) => {
      const scored = candidates.filter((candidate) => stageKey(candidate) === key && candidate.matchScore != null);
      return {
        label,
        count: candidates.filter((candidate) => stageKey(candidate) === key).length,
        average: scored.length ? scored.reduce((sum, candidate) => sum + (candidate.matchScore ?? 0), 0) / scored.length : null,
      };
    }).filter((row) => row.count > 0);

    return {
      decisions: decisions.length,
      blind: blind.length,
      reveals: firstReveal.size,
      early,
      flagged: candidates.filter((candidate) => candidate.flaggedSuspicious).length,
      byOutcome,
      truncated: all.length >= LIMIT,
    };
  }, [events.data, submissions.data]);

  const loading = events.isLoading || submissions.isLoading;
  const failed = events.isError || submissions.isError;
  const share = report.decisions ? Math.round((report.blind / report.decisions) * 100) : null;
  const reference = (id: string) => submissions.data?.find((candidate) => candidate.id === id);

  return (
    <>
      <PageHeader
        title="Fairness report"
        description="Whether candidates were judged before anyone knew who they were, measured from the audit log."
      />

      {failed ? (
        <Card><ErrorState message={getErrorMessage(events.error ?? submissions.error)} onRetry={() => { events.refetch(); submissions.refetch(); }} /></Card>
      ) : loading ? (
        <Card><LoadingRows rows={4} /></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-6 gap-y-6 sm:gap-x-8 lg:grid-cols-4">
            <Stat
              label="Decisions made blind"
              value={share == null ? '—' : `${share}%`}
              hint={report.decisions ? `${report.blind} of ${report.decisions} shortlist and reject decisions` : 'No screening decisions yet'}
            />
            <Stat label="Identities revealed" value={report.reveals} hint="Candidates whose name has been seen" />
            <Stat label="Revealed before a decision" value={report.early.length} hint="Name seen while still being screened" />
            <Stat label="Manipulation attempts caught" value={report.flagged} hint="Applications flagged before scoring" />
          </div>

          <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
            <Card>
              <CardHeader title="Match score by outcome" description="If screening follows merit, candidates who went further should have scored higher." />
              <CardBody>
                {report.byOutcome.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No candidates yet.</p>
                ) : (
                  <ul className="space-y-3.5">
                    {report.byOutcome.map((row) => (
                      <li key={row.label} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-4 text-sm">
                        <span>{row.label} <span className="tabular text-muted-foreground">{row.count}</span></span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                          {row.average != null && <span className="block h-full origin-left animate-grow rounded-full bg-foreground" style={{ width: `${row.average}%` }} />}
                        </span>
                        <span className="tabular w-24 whitespace-nowrap text-right">{row.average != null ? <><span className="font-medium">{Math.round(row.average)}</span> <span className="text-muted-foreground">avg</span></> : <span className="text-muted-foreground">Not scored</span>}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="How this is measured" />
              <CardBody className="max-w-prose space-y-3 text-sm leading-6 text-muted-foreground">
                <p>A shortlist or reject decision counts as blind when the audit log shows no reveal of that candidate before it. Hiring is not counted, because by then the name is meant to be known.</p>
                <p>A reveal counts as early when it came before any decision about that candidate. One or two can be legitimate; a pattern is worth asking about.</p>
                <p>{report.truncated ? `Based on the ${LIMIT} most recent audit entries and today's candidates.` : 'Based on every audit entry so far and today\'s candidates.'}</p>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title="Reveals to look at" description="Identities that were revealed before a shortlist or reject decision had been made." />
            {report.early.length === 0 ? (
              <EmptyState title="None" description="Every reveal so far came after a decision about that candidate." />
            ) : (
              <Table>
                <THead><tr><Th>Candidate</Th><Th>Revealed by</Th><Th>When</Th></tr></THead>
                <TBody>
                  {report.early.map((event) => {
                    const candidate = reference(event.entityId);
                    return (
                      <Tr key={event.id}>
                        <Td>
                          {candidate ? (
                            <Link to={candidateRoute(candidate.id)} className="hover:underline"><Reference submission={candidate} /></Link>
                          ) : (
                            <span className="text-muted-foreground">No longer in the workspace</span>
                          )}
                        </Td>
                        <Td>{event.actorId}</Td>
                        <Td className="whitespace-nowrap text-muted-foreground">{formatDateTime(event.timestamp)}</Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </Card>
        </>
      )}
    </>
  );
}
