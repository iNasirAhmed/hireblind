import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { getErrorMessage, getErrorStatus } from '@/lib/errors';
import type { PendingRegistration } from '@/lib/signIn';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout, EmailChip, FormError, authButton, authControl } from '@/components/auth/AuthLayout';
import { ProviderButtons } from '@/components/auth/ProviderButtons';

const MIN_PASSWORD_LENGTH = 8;

export default function Register() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const arrival = useLocation().state as { pending?: PendingRegistration } | null;

  // Set when Google or LinkedIn has already confirmed who this is; only the company is then needed.
  const [pending, setPending] = useState<PendingRegistration | null>(arrival?.pending ?? null);
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // The email is asked for first, as on the sign-in page; the rest follows on its own screen.
  const [step, setStep] = useState<'email' | 'details'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const enter = (data: { accessToken: string; refreshToken: string; user: Parameters<typeof setAuth>[2] }) => {
    setAuth(data.accessToken, data.refreshToken, data.user);
    navigate('/dashboard');
  };

  const register = async (event: FormEvent) => {
    event.preventDefault();
    if (!pending && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (pending) {
        enter((await api.post('/auth/oauth/complete', { companyName })).data);
      } else {
        await api.post('/auth/register', { companyName, fullName, email: email.trim(), password });
        // No verification email is sent yet, so the new owner is signed in straight away.
        enter((await api.post('/auth/login', { email: email.trim(), password })).data);
      }
    } catch (err) {
      if (pending && getErrorStatus(err) === 401) {
        // The provider's answer is only kept for a few minutes.
        setPending(null);
        setError(`That took a little too long. Continue with ${pending.provider} again, or fill in the form.`);
      } else {
        setError(getErrorMessage(err, 'Your workspace could not be created.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const signInInstead = <>Already have a workspace? <Link to="/login" className="font-medium text-brand hover:underline">Sign in</Link></>;

  if (pending) {
    return (
      <AuthLayout
        scene="register"
        tabTitle="Name your workspace"
        title={<><em>Name</em> your workspace.</>}
        description={<>{pending.provider} has confirmed who you are. One more thing and the workspace is yours: the company you are hiring for.</>}
        footer={signInInstead}
      >
        <Form onSubmit={register} className="space-y-5">
          <FormError message={error} />
          <div className="flex items-center gap-3 rounded-lg border bg-background px-4 py-3">
            <BadgeCheck className="size-5 shrink-0 text-success" aria-hidden />
            <p className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-medium">{pending.name || pending.email}</span>
              <span className="block truncate text-muted-foreground">{pending.email}</span>
            </p>
            <button type="button" onClick={() => setPending(null)} className="shrink-0 text-sm font-medium text-brand hover:underline">Not you?</button>
          </div>
          <Field label="Company name" htmlFor="companyName" required>
            <Input id="companyName" className={authControl} value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={255} autoComplete="organization" required autoFocus />
          </Field>
          <Button type="submit" variant="primary" className={authButton} loading={loading}>Create workspace</Button>
        </Form>
      </AuthLayout>
    );
  }

  if (step === 'email') {
    return (
      <AuthLayout
        scene="register"
        tabTitle="Create your workspace"
        title={<><em>Create</em> your workspace.</>}
        description="Set up HireBlind for your company. You become the workspace owner."
        footer={signInInstead}
      >
        <div className="space-y-7">
          <Form className="space-y-5" onSubmit={(event) => { event.preventDefault(); setError(''); setStep('details'); }}>
            <FormError message={error} />
            <Field label="Work email" htmlFor="email">
              <Input id="email" name="email" type="email" className={authControl} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="you@company.com" required autoFocus />
            </Field>
            <Button type="submit" variant="primary" className={authButton}>Continue</Button>
          </Form>
          <ProviderButtons verb="Sign up" />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      scene="register"
      tabTitle="Create your workspace"
      title={<><em>Create</em> your workspace.</>}
      footer={signInInstead}
    >
      <Form onSubmit={register} className="space-y-5">
        <FormError message={error} />
        <EmailChip email={email.trim()} onChange={() => { setError(''); setStep('email'); }} />
        {/* Kept in the form, unseen, so a password manager saves the password against this address. */}
        <input type="email" name="email" autoComplete="username" value={email.trim()} readOnly hidden />
        <Field label="Company name" htmlFor="companyName" required>
          <Input id="companyName" className={authControl} value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={255} autoComplete="organization" required autoFocus />
        </Field>
        <Field label="Your name" htmlFor="fullName" required>
          <Input id="fullName" className={authControl} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={255} autoComplete="name" required />
        </Field>
        <Field label="Password" htmlFor="password" required hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
          <Input id="password" name="password" type="password" className={authControl} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </Field>
        <Button type="submit" variant="primary" className={authButton} loading={loading}>Create workspace</Button>
      </Form>
    </AuthLayout>
  );
}
