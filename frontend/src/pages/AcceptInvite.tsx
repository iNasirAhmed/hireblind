import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Shield } from 'lucide-react';
import { api } from '../lib/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';

const MIN_PASSWORD_LENGTH = 8;

/**
 * Landing page for invitation links shared by a team admin. The invitee chooses a password,
 * after which they can sign in normally.
 */
export default function AcceptInvite() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/auth/accept-invite', { token, password });
      navigate('/login', { replace: true, state: { invitationAccepted: true } });
    } catch (err: unknown) {
      const message = axios.isAxiosError(err) ? err.response?.data?.message : undefined;
      setError(message || 'This invitation is invalid or has expired. Ask your admin for a new one.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6 py-12 text-slate-950 antialiased">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-12 inline-flex w-fit items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-950">
          <ArrowLeft className="h-4 w-4" /> Back to HireBlind
        </Link>
        <div className="mb-8">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg bg-slate-950 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">Join your team</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">Choose a password to activate your HireBlind account.</p>
        </div>

        {!token ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            This link is missing its invitation token. Ask your admin to share the invitation again.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
              <Input id="password" type="password" autoComplete="new-password" value={password}
                     onChange={(e) => setPassword(e.target.value)} className="h-10" required />
            </div>
            <div className="space-y-2">
              <label htmlFor="confirm" className="text-sm font-medium text-slate-700">Confirm password</label>
              <Input id="confirm" type="password" autoComplete="new-password" value={confirm}
                     onChange={(e) => setConfirm(e.target.value)} className="h-10" required />
            </div>
            {error && <p className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            <Button type="submit" disabled={loading} className="h-10 w-full bg-slate-950 text-white hover:bg-slate-800">
              {loading ? 'Activating...' : 'Activate account'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
