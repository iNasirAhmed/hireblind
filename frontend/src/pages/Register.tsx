import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import axios from 'axios';
import { api } from '@/lib/api';
import { GOOGLE_SIGN_IN_ENABLED } from '@/lib/google';
import { getErrorMessage } from '@/lib/errors';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Field, Input } from '@/components/ui/input';
import { AuthLayout, Divider, FormError, GoogleButton } from '@/components/auth/AuthLayout';

const MIN_PASSWORD_LENGTH = 8;

interface GoogleState {
  googleCredential?: string;
  googleEmail?: string;
  googleName?: string;
}

export default function Register() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const fromLogin = (useLocation().state as GoogleState | null) ?? {};

  // Set once Google has verified the user; only the company name is then needed.
  const [googleCredential, setGoogleCredential] = useState<string | null>(fromLogin.googleCredential ?? null);
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState(fromLogin.googleName ?? '');
  const [email, setEmail] = useState(fromLogin.googleEmail ?? '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const finish = (data: { accessToken: string; refreshToken: string; user: Parameters<typeof setAuth>[2] }) => {
    setAuth(data.accessToken, data.refreshToken, data.user);
    navigate('/dashboard');
  };

  const register = async (e: FormEvent) => {
    e.preventDefault();
    if (!googleCredential && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (googleCredential) {
        finish((await api.post('/auth/google', { credential: googleCredential, companyName })).data);
      } else {
        await api.post('/auth/register', { companyName, fullName, email, password });
        // No verification email is sent yet, so the new owner is signed in straight away.
        finish((await api.post('/auth/login', { email, password })).data);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Your workspace could not be created.'));
    } finally {
      setLoading(false);
    }
  };

  const continueWithGoogle = useGoogleLogin({
    onSuccess: async ({ access_token }) => {
      setLoading(true);
      setError('');
      try {
        finish((await api.post('/auth/google', { credential: access_token })).data);
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 428 && err.response.data?.requiresRegistration) {
          setGoogleCredential(access_token);
          setEmail(err.response.data.email ?? '');
          setFullName(err.response.data.name ?? '');
        } else {
          setError(getErrorMessage(err, 'Google sign-up failed.'));
        }
      } finally {
        setLoading(false);
      }
    },
    onError: () => setError('Google sign-up was cancelled or failed.'),
  });

  return (
    <AuthLayout
      scene="register"
      title="Create your workspace"
      description={googleCredential ? 'Your Google account is verified. Add your company to finish.' : 'Set up HireBlind for your company. You become the workspace owner.'}
      footer={<>Already have a workspace? <Link to="/login" className="font-medium text-brand hover:underline">Sign in</Link></>}
    >
      <Form onSubmit={register} className="space-y-4">
        <FormError message={error} />
        <Field label="Company name" htmlFor="companyName" required>
          <Input id="companyName" value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={255} autoComplete="organization" required autoFocus />
        </Field>
        <Field label="Your name" htmlFor="fullName" required>
          <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={255} autoComplete="name" required disabled={!!googleCredential} />
        </Field>
        <Field label="Work email" htmlFor="email" required>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required disabled={!!googleCredential} />
        </Field>
        {!googleCredential && (
          <Field label="Password" htmlFor="password" required hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
          </Field>
        )}
        <Button type="submit" variant="primary" className="w-full" loading={loading}>Create workspace</Button>
        {GOOGLE_SIGN_IN_ENABLED && !googleCredential && (
          <>
            <Divider />
            <GoogleButton label="Sign up with Google" onClick={() => continueWithGoogle()} disabled={loading} />
          </>
        )}
      </Form>
    </AuthLayout>
  );
}
