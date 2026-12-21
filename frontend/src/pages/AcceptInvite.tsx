import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout, FormError, authButton, authControl } from '@/components/auth/AuthLayout';

const MIN_PASSWORD_LENGTH = 8;

/** Landing page for an invitation link. The invitee chooses a password, then signs in. */
export default function AcceptInvite() {
  const navigate = useNavigate();
  const token = useSearchParams()[0].get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/accept-invite', { token, password });
      navigate('/login', { replace: true, state: { invitationAccepted: true } });
    } catch (err) {
      setError(getErrorMessage(err, 'This invitation is no longer valid. Ask your admin for a new one.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout scene="invite" tabTitle="Join your team" title={<><em>Join</em> your team.</>} description="Choose a password to activate your account.">
      {!token ? (
        <FormError message="This link is missing its invitation token. Ask your admin to send the invitation again." />
      ) : (
        <Form onSubmit={submit} className="space-y-5">
          <FormError message={error} />
          <Field label="Password" htmlFor="password" required hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
            <Input id="password" type="password" autoComplete="new-password" className={authControl} value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
          </Field>
          <Field label="Confirm password" htmlFor="confirm" required>
            <Input id="confirm" type="password" autoComplete="new-password" className={authControl} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </Field>
          <Button type="submit" variant="primary" className={authButton} loading={loading}>Activate account</Button>
        </Form>
      )}
    </AuthLayout>
  );
}
