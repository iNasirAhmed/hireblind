import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { useSignInOptions } from '@/lib/signIn';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout, EmailChip, FormError, FormNotice, authButton, authControl } from '@/components/auth/AuthLayout';
import { CodeInput } from '@/components/auth/CodeInput';
import { ProviderButtons } from '@/components/auth/ProviderButtons';

/** The email is asked for first; how to prove it is yours comes second. */
type Step = 'email' | 'password' | 'code';

/** The server will not send a second code sooner than this. */
const RESEND_AFTER_SECONDS = 30;

interface Arrival {
  invitationAccepted?: boolean;
  /** Why a sign-in through an outside provider did not work out. */
  error?: string;
}

export default function Login() {
  const navigate = useNavigate();
  const arrival = (useLocation().state as Arrival | null) ?? {};
  const { accessToken, setAuth } = useAuthStore();
  const { emailCode: codeOffered } = useSignInOptions();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(arrival.error ?? '');
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  if (accessToken) {
    return <Navigate to="/dashboard" replace />;
  }

  const address = email.trim();

  const go = (next: Step) => {
    setError('');
    setPassword('');
    setCode('');
    setStep(next);
  };

  const enter = (data: { accessToken: string; refreshToken: string; user: Parameters<typeof setAuth>[2] }) => {
    setAuth(data.accessToken, data.refreshToken, data.user);
    navigate('/dashboard');
  };

  const signInWithPassword = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      enter((await api.post('/auth/login', { email: address, password })).data);
    } catch (err) {
      setError(getErrorMessage(err, 'Sign-in failed. Check your email and password.'));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = async () => {
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/email-code', { email: address });
      setPassword('');
      setCode('');
      setResendIn(RESEND_AFTER_SECONDS);
      setStep('code');
    } catch (err) {
      setError(getErrorMessage(err, 'We could not send a code. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const signInWithCode = async (digits: string) => {
    if (digits.length < 6 || loading) return;
    setLoading(true);
    setError('');
    try {
      enter((await api.post('/auth/email-code/verify', { email: address, code: digits })).data);
    } catch (err) {
      setCode('');
      setError(getErrorMessage(err, 'That code is not right, or it has expired.'));
      // The field was disabled while the code was checked, which drops focus.
      window.setTimeout(() => document.getElementById('code')?.focus(), 0);
    } finally {
      setLoading(false);
    }
  };

  if (step === 'code') {
    return (
      <AuthLayout
        scene="signIn"
        tabTitle="Check your email"
        title={<><em>Check</em> your email.</>}
        // The same words whether or not the address has an account, so this page cannot be used to find accounts.
        description={<>If <span className="font-medium text-foreground">{address}</span> has a HireBlind account, a 6-digit code is on its way to it. The code works once and expires in 10 minutes.</>}
        footer={<>Nothing arrived? Check the spam folder, or <Link to="/register" className="font-medium text-brand hover:underline">create a workspace</Link> if you are new here.</>}
      >
        <form className="space-y-5" noValidate onSubmit={(event) => { event.preventDefault(); void signInWithCode(code); }}>
          <FormError message={error} />
          <Field label="Sign-in code" htmlFor="code">
            <CodeInput id="code" value={code} onChange={setCode} onComplete={(digits) => void signInWithCode(digits)} disabled={loading} invalid={!!error && code === ''} autoFocus />
          </Field>
          <Button type="submit" variant="primary" className={authButton} loading={loading} disabled={code.length < 6}>Sign in</Button>
          <p className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
            <button type="button" disabled={resendIn > 0 || loading} onClick={() => void sendCode()} className="font-medium text-brand hover:underline disabled:font-normal disabled:text-muted-foreground disabled:no-underline">
              {resendIn > 0 ? <>Send a new code in <span className="tabular">{resendIn}s</span></> : 'Send a new code'}
            </button>
            <button type="button" onClick={() => go('password')} className="text-muted-foreground hover:text-foreground hover:underline">Use your password instead</button>
          </p>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      scene="signIn"
      tabTitle="Sign in"
      title={<><em>Sign in</em> to your workspace.</>}
      footer={<>New to HireBlind? <Link to="/register" className="font-medium text-brand hover:underline">Create a workspace</Link></>}
    >
      {step === 'email' ? (
        <div className="space-y-7">
          <Form className="space-y-5" onSubmit={(event) => { event.preventDefault(); go('password'); }}>
            {arrival.invitationAccepted && !error && <FormNotice>Your account is active. Sign in with the password you just chose.</FormNotice>}
            <FormError message={error} />
            <Field label="Email" htmlFor="email">
              <Input id="email" name="email" type="email" autoComplete="username" placeholder="you@company.com" className={authControl} value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </Field>
            <Button type="submit" variant="primary" className={authButton}>Continue</Button>
          </Form>
          <ProviderButtons />
        </div>
      ) : (
        <Form className="space-y-5" onSubmit={signInWithPassword}>
          <FormError message={error} />
          <EmailChip email={address} onChange={() => go('email')} />
          {/* Kept in the form, unseen, so a password manager knows which account the password is for. */}
          <input type="email" name="email" autoComplete="username" value={address} readOnly hidden />
          <Field label="Password" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" className={authControl} value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
          </Field>
          <p className="-mt-2 text-right text-sm">
            <Link to="/forgot-password" className="text-muted-foreground hover:text-foreground hover:underline">Forgot your password?</Link>
          </p>
          <Button type="submit" variant="primary" className={authButton} loading={loading}>Sign in</Button>
          {codeOffered && (
            <Button type="button" variant="secondary" className={authButton} disabled={loading} onClick={() => void sendCode()}>
              <Mail aria-hidden /> Email me a sign-in code instead
            </Button>
          )}
        </Form>
      )}
    </AuthLayout>
  );
}
