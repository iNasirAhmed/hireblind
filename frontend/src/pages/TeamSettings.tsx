import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Link2, ShieldCheck, UserMinus, UserPlus, UserX } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useAction } from '@/lib/useAction';
import { sentenceCase } from '@/lib/display';
import { getErrorMessage } from '@/lib/errors';
import type { TeamMember } from '@/lib/types';
import type { Tone } from '@/components/ui/badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input, Select } from '@/components/ui/input';
import { Avatar, RelativeDate } from '@/components/ui/candidate';
import { ActionsMenu, ActionsMenuItem } from '@/components/ui/menu';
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
  const [cancelling, setCancelling] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [changing, setChanging] = useState<TeamMember | null>(null);
  const [newRole, setNewRole] = useState<InviteRole>('RECRUITER');

  const team = useQuery<TeamMember[]>({
    queryKey: ['team'],
    queryFn: () => api.get('/iam/team').then((res) => res.data),
  });

  const invite = useAction<void, { invitationToken: string }>({
    run: () => api.post('/iam/invitations', { email: email.trim(), fullName: fullName.trim() || undefined, role }).then((res) => res.data),
    failure: 'The invitation could not be created.',
    invalidate: [['team']],
    onDone: (result) => {
      showLink(result.invitationToken);
      setInviteOpen(false);
      setEmail('');
      setFullName('');
      setRole('RECRUITER');
    },
  });

  const showLink = (token: string) => {
    // There is no email delivery yet, so the admin shares this single-use link.
    setInviteLink(`${window.location.origin}/accept-invite?token=${encodeURIComponent(token)}`);
    setCopied(false);
  };
  // Inviting the same address again issues a fresh link and makes the old one useless.
  const reissue = useAction<TeamMember, { invitationToken: string }>({
    run: (member) => api.post('/iam/invitations', { email: member.email, fullName: member.fullName || undefined, role: member.role }).then((res) => res.data),
    failure: 'A new link could not be created.',
    invalidate: [['team']],
    onDone: (result) => showLink(result.invitationToken),
  });
  const cancel = useAction<TeamMember>({
    run: (member) => api.delete(`/iam/invitations/${member.id}`),
    success: 'Invitation cancelled. The link no longer works.',
    failure: 'The invitation could not be cancelled.',
    invalidate: [['team']],
    onDone: () => setCancelling(null),
  });

  const changeRole = useAction<{ member: TeamMember; role: InviteRole }>({
    run: ({ member, role: next }) => api.patch(`/iam/team/${member.id}`, { role: next }),
    success: 'Role changed. It applies the next time they sign in or within 15 minutes.',
    failure: 'The role could not be changed.',
    invalidate: [['team']],
    onDone: () => setChanging(null),
  });
  const remove = useAction<TeamMember>({
    run: (member) => api.delete(`/iam/team/${member.id}`),
    success: 'Member removed. They can no longer sign in.',
    failure: 'The member could not be removed.',
    invalidate: [['team']],
    onDone: () => setRemoving(null),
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
              <tr><Th>Member</Th><Th>Role</Th><Th>Status</Th><Th>Added</Th><Th className="w-10"><span className="sr-only">Actions</span></Th></tr>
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
                    <Td className="whitespace-nowrap text-muted-foreground"><RelativeDate value={member.createdAt} /></Td>
                    <Td>
                      {member.status === 'INVITED' ? (
                        <ActionsMenu label={`Actions for ${member.fullName || member.email}`}>
                          <ActionsMenuItem onSelect={() => reissue.mutate(member)}><Link2 aria-hidden /> Get a new invitation link</ActionsMenuItem>
                          <ActionsMenuItem danger onSelect={() => setCancelling(member)}><UserX aria-hidden /> Cancel invitation</ActionsMenuItem>
                        </ActionsMenu>
                      ) : member.role !== 'OWNER' && member.id !== user?.id ? (
                        // The owner and your own account are never managed from here; the server enforces the rest.
                        <ActionsMenu label={`Actions for ${member.fullName || member.email}`}>
                          <ActionsMenuItem onSelect={() => { setNewRole(member.role as InviteRole); setChanging(member); }}><ShieldCheck aria-hidden /> Change role</ActionsMenuItem>
                          <ActionsMenuItem danger onSelect={() => setRemoving(member)}><UserMinus aria-hidden /> Remove from workspace</ActionsMenuItem>
                        </ActionsMenu>
                      ) : null}
                    </Td>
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

      <Dialog open={!!changing} onOpenChange={(open) => !open && setChanging(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription>What {changing?.fullName || changing?.email} is allowed to do in this workspace.</DialogDescription>
          </DialogHeader>
          <Field label="Role" htmlFor="change-role" hint={ROLE_HELP[newRole]}>
            <Select id="change-role" value={newRole} onChange={(e) => setNewRole(e.target.value as InviteRole)}>
              {roles.map((option) => <option key={option} value={option}>{sentenceCase(option)}</option>)}
            </Select>
          </Field>
          <DialogFooter>
            <Button onClick={() => setChanging(null)}>Cancel</Button>
            <Button variant="primary" loading={changeRole.isPending} disabled={newRole === changing?.role} onClick={() => changing && changeRole.mutate({ member: changing, role: newRole })}>Change role</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removing?.fullName || removing?.email}?</DialogTitle>
            <DialogDescription>
              They will no longer be able to sign in. Their notes, interview feedback and audit entries stay, with their name on them. You can invite them again later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setRemoving(null)}>Keep member</Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => removing && remove.mutate(removing)}>Remove member</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelling} onOpenChange={(open) => !open && setCancelling(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel this invitation?</DialogTitle>
            <DialogDescription>
              {cancelling?.fullName || cancelling?.email} will be removed from the team list and the link you sent them will stop working. You can invite them again later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setCancelling(null)}>Keep invitation</Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancelling && cancel.mutate(cancelling)}>Cancel invitation</Button>
          </DialogFooter>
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
