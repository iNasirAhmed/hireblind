import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { AuthLayout, FormError, authButton, authControl } from '@/components/auth/AuthLayout';

const MIN_PASSWORD_LENGTH = 8;

/** Chooses a new password, using the link from the reset email. */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      toast.success('Password changed. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'The password could not be changed. Request a new link and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const footer = <><Link to="/forgot-password" className="font-medium text-brand hover:underline">Request a new link</Link></>;

  return (
    <AuthLayout scene="recover" tabTitle="Choose a new password" title={<><em>Choose</em> a new password.</>} description="This replaces your old password straight away." footer={footer}>
      {!token ? (
        <FormError message="This link is missing its reset code. Open the link from the email again, or request a new one." />
      ) : (
        <Form onSubmit={submit} className="space-y-5">
          <FormError message={error} />
          <Field label="New password" htmlFor="password" required hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
            <Input id="password" type="password" autoComplete="new-password" className={authControl} value={password} onChange={(e) => setPassword(e.target.value)} minLength={MIN_PASSWORD_LENGTH} maxLength={128} required autoFocus />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" required>
            <Input id="confirm" type="password" autoComplete="new-password" className={authControl} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </Field>
          <Button type="submit" variant="primary" className={authButton} loading={loading}>Change password</Button>
        </Form>
      )}
    </AuthLayout>
  );
}
