import { useQuery } from '@tanstack/react-query';
import { api } from './api';

/** An outside account people can sign in with, e.g. Google. */
export interface SignInProvider {
  id: string;
  name: string;
}

/** The ways of signing in, besides a password, that the server offers. */
export interface SignInOptions {
  /** A 6-digit code can be sent by email. */
  emailCode: boolean;
  providers: SignInProvider[];
}

/** What a provider's sign-in leads to when the person has no account yet. */
export interface PendingRegistration {
  email: string;
  name: string;
  /** The provider's name, e.g. "Google". */
  provider: string;
}

const PASSWORD_ONLY: SignInOptions = { emailCode: false, providers: [] };

export const signInOptionsQuery = {
  queryKey: ['sign-in-options'],
  queryFn: async () => (await api.get<SignInOptions>('/auth/providers')).data,
  staleTime: 5 * 60_000,
  retry: false,
} as const;

/** Until the server answers, and if it cannot be reached, only the password is offered. */
export function useSignInOptions(): SignInOptions {
  return useQuery(signInOptionsQuery).data ?? PASSWORD_ONLY;
}

/** Leaves the app for the provider's own sign-in page. The server brings the visitor back to /auth/callback. */
export function startProviderSignIn(providerId: string) {
  window.location.assign(`/api/auth/oauth/${encodeURIComponent(providerId)}/start`);
}

const PROVIDER_ERRORS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled. Nothing has changed.',
  expired: 'That sign-in took too long or was started somewhere else. Please try again.',
  unverified: 'That account’s email address has not been verified by the provider, so it cannot be used to sign in here.',
  unavailable: 'That way of signing in is not available right now. Try another, or try again in a minute.',
  failed: 'Sign-in could not be completed. Please try again.',
};

/** Our own wording for the reason the server gives when a provider sign-in does not work out. */
export function providerErrorMessage(reason: string | null | undefined): string {
  return PROVIDER_ERRORS[reason ?? ''] ?? PROVIDER_ERRORS.failed;
}

/** Keeps the digits of whatever was typed or pasted ("123 456", "Code: 123456"), up to the code's length. */
export function digitsOnly(text: string, length = 6): string {
  return text.replace(/\D/g, '').slice(0, length);
}
