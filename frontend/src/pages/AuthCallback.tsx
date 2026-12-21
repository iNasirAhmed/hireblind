import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { api } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { providerErrorMessage, type PendingRegistration } from '@/lib/signIn';
import { usePageTitle } from '@/lib/usePageTitle';
import { useAuthStore, type User } from '@/store/authStore';
import { BrandMark } from '@/components/ui/brand';

type Outcome =
  | { kind: 'session'; accessToken: string; refreshToken: string; user: User }
  | { kind: 'register'; pending: PendingRegistration }
  | { kind: 'error'; message: string };

/**
 * Collects the session after the provider has sent the visitor back. The server keeps who they
 * are in a cookie this page cannot read; this call trades it for a session, or learns that the
 * person is new and needs a workspace.
 */
async function collect(): Promise<Outcome> {
  try {
    const { data } = await api.post('/auth/oauth/complete', {});
    return { kind: 'session', ...data };
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 428 && err.response.data?.requiresRegistration) {
      const { email, name, provider } = err.response.data;
      return { kind: 'register', pending: { email, name, provider } };
    }
    return { kind: 'error', message: getErrorMessage(err, providerErrorMessage('failed')) };
  }
}

// The identity can be collected once. In development React mounts this page twice, so both
// mounts share one request.
let collecting: Promise<Outcome> | null = null;

/** Where Google or LinkedIn hand the visitor back to. Shows nothing but "signing you in". */
export default function AuthCallback() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  usePageTitle('Signing you in');

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('error');
    if (reason) {
      navigate('/login', { replace: true, state: { error: providerErrorMessage(reason) } });
      return;
    }

    let current = true;
    collecting ??= collect().finally(() => { collecting = null; });
    void collecting.then((outcome) => {
      if (!current) return;
      if (outcome.kind === 'session') {
        setAuth(outcome.accessToken, outcome.refreshToken, outcome.user);
        navigate('/dashboard', { replace: true });
      } else if (outcome.kind === 'register') {
        navigate('/register', { replace: true, state: { pending: outcome.pending } });
      } else {
        navigate('/login', { replace: true, state: { error: outcome.message } });
      }
    });
    return () => { current = false; };
  }, [navigate, setAuth]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-card px-6" role="status">
      <BrandMark className="size-10 animate-pulse" />
      <p className="font-serif text-2xl">Signing you in…</p>
    </div>
  );
}
