import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useAction } from '@/lib/useAction';
import { formatDate, sentenceCase } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import type { TeamMember } from '@/lib/types';
import type { Tone } from '@/components/ui/badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input, Select } from '@/components/ui/input';
import { Avatar } from '@/components/ui/candidate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, ErrorState, LoadingRows, PageHeader } from '@/components/ui/page';
import { TBody, THead, Table, Td, Th, Tr } from '@/components/ui/table';

type InviteRole = 'ADMIN' | 'RECRUITER' | 'INTERVIEWER';

const ROLE_HELP: Record<InviteRole, string> = {
  ADMIN: 'Manages jobs and the team, reveals identities, and reads the audit log.',
  RECRUITER: 'Reviews, shortlists and rejects candidates. Cannot reveal identities.',
  INTERVIEWER: 'Views jobs and anonymised candidates. Cannot change anything.',
};

const MEMBER_STATUS: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  UNVERIFIED: { label: 'Active', tone: 'success' },
  INVITED: { label: 'Invited', tone: 'warning' },
  DISABLED: { label: 'Disabled', tone: 'neutral' },
};

export default function TeamSettings() {
  const user = useAuthStore((state) => state.user);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<InviteRole>('RECRUITER');
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const team = useQuery<TeamMember[]>({
    queryKey: ['team'],
    queryFn: () => api.get('/iam/team').then((res) => res.data),
  });

  const invite = useAction<void, { invitationToken: string }>({
    run: () => api.post('/iam/invitations', { email: email.trim(), fullName: fullName.trim() || undefined, role }).then((res) => res.data),
    failure: 'The invitation could not be created.',
    invalidate: [['team']],
    onDone: (result) => {
      // There is no email delivery yet, so the admin shares this single-use link.
      setInviteLink(`${window.location.origin}/accept-invite?token=${encodeURIComponent(result.invitationToken)}`);
      setCopied(false);
      setInviteOpen(false);
      setEmail('');
      setFullName('');
      setRole('RECRUITER');
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (email.trim()) invite.mutate();
  };

  const roles: InviteRole[] = ['ADMIN', 'RECRUITER', 'INTERVIEWER'];

  return (
    <>
      <PageHeader
        title="Team"
        description="People in your workspace and what each can do."
        actions={<Button variant="primary" onClick={() => setInviteOpen(true)}><UserPlus /> Invite member</Button>}
      />

      <Card>
        {team.isLoading ? (
          <LoadingRows rows={3} />
        ) : team.isError ? (
          <ErrorState message={getErrorMessage(team.error)} onRetry={() => team.refetch()} />
        ) : (
          <Table>
            <THead>
              <tr><Th>Member</Th><Th>Role</Th><Th>Status</Th><Th>Joined</Th></tr>
            </THead>
            <TBody>
              {(team.data ?? []).map((member) => {
                const status = MEMBER_STATUS[member.status ?? ''] ?? { label: sentenceCase(member.status), tone: 'neutral' as Tone };
                return (
                  <Tr key={member.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={member.fullName || member.email} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {member.fullName || member.email}
                            {member.id === user?.id && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>{sentenceCase(member.role)}</Td>
                    <Td><Badge tone={status.tone}>{status.label}</Badge></Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{formatDate(member.createdAt)}</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <Form onSubmit={submit} className="contents">
            <DialogHeader>
              <DialogTitle>Invite a team member</DialogTitle>
              <DialogDescription>You will get a link to share with them. They choose their own password.</DialogDescription>
            </DialogHeader>
            <Field label="Email" htmlFor="invite-email" required>
              <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
            </Field>
            <Field label="Full name" htmlFor="invite-name">
              <Input id="invite-name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Role" htmlFor="invite-role" hint={ROLE_HELP[role]}>
              <Select id="invite-role" value={role} onChange={(e) => setRole(e.target.value as InviteRole)}>
                {roles.map((option) => <option key={option} value={option}>{sentenceCase(option)}</option>)}
              </Select>
            </Field>
            <DialogFooter>
              <Button type="button" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={invite.isPending} disabled={!email.trim()}>Create invitation</Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!inviteLink} onOpenChange={(open) => !open && setInviteLink(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Invitation ready</DialogTitle>
            <DialogDescription>Send this link to your teammate. It works once and expires in 7 days.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={inviteLink ?? ''} aria-label="Invitation link" className="font-mono text-xs" onFocus={(e) => e.target.select()} />
            <Button
              onClick={async () => {
                if (!inviteLink) return;
                await navigator.clipboard.writeText(inviteLink).catch(() => undefined);
                setCopied(true);
              }}
            >
              {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <DialogFooter>
            <Button variant="primary" onClick={() => setInviteLink(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
