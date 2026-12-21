import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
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

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { accessToken, setAuth } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const invitationAccepted = (location.state as { invitationAccepted?: boolean } | null)?.invitationAccepted;

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      setAuth(data.accessToken, data.refreshToken, data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err, 'Sign-in failed. Check your email and password.'));
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = useGoogleLogin({
    onSuccess: async ({ access_token }) => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.post('/auth/google', { credential: access_token });
        setAuth(data.accessToken, data.refreshToken, data.user);
        navigate('/dashboard');
      } catch (err) {
        // 428: Google verified the user but there is no workspace yet. Finish on the register page.
        if (axios.isAxiosError(err) && err.response?.status === 428 && err.response.data?.requiresRegistration) {
          navigate('/register', {
            state: { googleCredential: access_token, googleEmail: err.response.data.email, googleName: err.response.data.name },
          });
        } else {
          setError(getErrorMessage(err, 'Google sign-in failed.'));
        }
      } finally {
        setLoading(false);
      }
    },
    onError: () => setError('Google sign-in was cancelled or failed.'),
  });

  if (accessToken) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <AuthLayout
      scene="signIn"
      title="Sign in"
      description="Welcome back. Sign in to your hiring workspace."
      footer={<>New to HireBlind? <Link to="/register" className="font-medium text-brand hover:underline">Create a workspace</Link></>}
    >
      <Form onSubmit={signIn} className="space-y-4">
        {invitationAccepted && !error && (
          <p role="status" className="rounded-md border border-success/25 bg-success-subtle px-3 py-2 text-sm text-success">
            Your account is active. Sign in with the password you just chose.
          </p>
        )}
        <FormError message={error} />
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <p className="-mt-1 text-right text-sm">
          <Link to="/forgot-password" className="text-muted-foreground hover:text-foreground hover:underline">Forgot your password?</Link>
        </p>
        <Button type="submit" variant="primary" className="w-full" loading={loading}>Sign in</Button>
        {GOOGLE_SIGN_IN_ENABLED && (
          <>
            <Divider />
            <GoogleButton label="Continue with Google" onClick={() => signInWithGoogle()} disabled={loading} />
          </>
        )}
      </Form>
    </AuthLayout>
  );
}
