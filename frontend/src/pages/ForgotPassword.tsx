import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout, FormError } from '@/components/auth/AuthLayout';

/** Asks for the account's email and sends a reset link to it. */
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err, 'We could not send the link. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const back = <><Link to="/login" className="font-medium text-brand hover:underline">Back to sign in</Link></>;

  if (sent) {
    return (
      <AuthLayout scene="recover" title="Check your email" footer={back}>
        {/* The same message whether or not the address has an account, so this page cannot be used to find accounts. */}
        <p role="status" className="text-sm leading-6 text-muted-foreground">
          If <span className="font-medium text-foreground">{email.trim()}</span> belongs to a HireBlind account, a link to choose a new password is on its way. It works once and expires in 30 minutes.
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          Nothing arrived? Check the spam folder, or{' '}
          <button type="button" className="font-medium text-brand hover:underline" onClick={() => setSent(false)}>try another address</button>.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout scene="recover" title="Forgot your password?" description="Enter the email you sign in with and we will send you a link to choose a new one." footer={back}>
      <Form onSubmit={submit} className="space-y-4">
        <FormError message={error} />
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={loading}>Send reset link</Button>
      </Form>
    </AuthLayout>
  );
}
