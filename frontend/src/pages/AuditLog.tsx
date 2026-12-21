import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { api } from '@/lib/api';
import { actorLabel, auditAction, auditEntity, candidateRoute, formatDateTime, formatRelativeDay, jobRoute } from '@/lib/display';
import { useCampaigns, useSubmissions } from '@/lib/queries';
import { getErrorMessage } from '@/lib/errors';
import type { AuditEvent } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Reference } from '@/components/ui/candidate';
import { Select } from '@/components/ui/input';
import { Card, EmptyState, ErrorState, LoadingRows, PageHeader } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';

/** Actions that expose personal data are highlighted. */
const SENSITIVE = new Set(['IDENTITY_REVEALED', 'RESUME_DOWNLOADED']);
const LIMIT = 500;

function entityLink(event: AuditEvent) {
  if (event.entityType === 'SUBMISSION') return candidateRoute(event.entityId);
  if (event.entityType === 'CAMPAIGN') return jobRoute(event.entityId);
  return null;
}

export default function AuditLog() {
  const [action, setAction] = useState('');
  // Used to show what an entry is about by the name people know it by, not by its id.
  const submissions = useSubmissions();
  const campaigns = useCampaigns();

  const events = useQuery<AuditEvent[]>({
    queryKey: ['audit-events'],
    queryFn: () => api.get('/audit/events', { params: { limit: LIMIT } }).then((res) => res.data),
  });

  const all = useMemo(() => events.data ?? [], [events.data]);
  const actions = useMemo(() => [...new Set(all.map((event) => event.actionType))].sort(), [all]);
  const visible = action ? all.filter((event) => event.actionType === action) : all;

  return (
    <>
      <PageHeader
        title="Audit log"
        description="A permanent record of sensitive actions in your workspace. Entries cannot be edited or deleted."
        actions={
          <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action" className="w-56">
            <option value="">All actions</option>
            {actions.map((item) => <option key={item} value={item}>{auditAction(item)}</option>)}
          </Select>
        }
      />

      <Card>
        {events.isLoading ? (
          <LoadingRows />
        ) : events.isError ? (
          <ErrorState message={getErrorMessage(events.error)} onRetry={() => events.refetch()} />
        ) : all.length === 0 ? (
          <EmptyState icon={<ScrollText />} title="Nothing recorded yet" description="Applications received, shortlist decisions, identity reveals and resume downloads appear here." />
        ) : (
          <>
            <Table>
              <THead>
                <tr><Th>When</Th><Th>Action</Th><Th>By</Th><Th>On</Th></tr>
              </THead>
              <TBody>
                {visible.map((event) => {
                  const link = entityLink(event);
                  const candidate = event.entityType === 'SUBMISSION' ? submissions.data?.find((item) => item.id === event.entityId) : undefined;
                  const job = event.entityType === 'CAMPAIGN' ? campaigns.data?.find((item) => item.id === event.entityId) : undefined;
                  const time = new Date(event.timestamp).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
                  return (
                    // The trace reference is for support, so it stays out of the way in the row's tooltip.
                    <Tr key={event.id} title={event.correlationId ? `Trace reference ${event.correlationId}` : undefined}>
                      <Td className="whitespace-nowrap">
                        <time dateTime={event.timestamp} title={formatDateTime(event.timestamp)}>
                          {formatRelativeDay(event.timestamp)} <span className="tabular text-muted-foreground">{time}</span>
                        </time>
                      </Td>
                      <Td><Badge tone={SENSITIVE.has(event.actionType) ? 'warning' : 'neutral'}>{auditAction(event.actionType)}</Badge></Td>
                      <Td>{actorLabel(event.actorType, event.actorId)}</Td>
                      <Td>
                        {candidate ? (
                          <Link to={candidateRoute(candidate.id)} className="hover:underline"><Reference submission={candidate} /></Link>
                        ) : job ? (
                          <Link to={jobRoute(job.id)} className="hover:underline">{job.title}</Link>
                        ) : (
                          <>
                            {link ? <Link to={link} className="hover:underline">{auditEntity(event.entityType)}</Link> : auditEntity(event.entityType)}
                            <span className="ml-1.5 font-mono text-xs text-muted-foreground" title={event.entityId}>{event.entityId.slice(0, 8)}</span>
                          </>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <p className="border-t py-3 text-xs text-muted-foreground">
              Showing {visible.length} of {all.length}{all.length >= LIMIT ? ` most recent (limit ${LIMIT})` : ''}
            </p>
          </>
        )}
      </Card>
    </>
  );
}
