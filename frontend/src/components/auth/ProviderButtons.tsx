import { useState } from 'react';
import { CircleUserRound } from 'lucide-react';
import { startProviderSignIn, useSignInOptions } from '@/lib/signIn';
import { cn } from '@/lib/utils';
import { Divider } from './AuthLayout';

/** Each provider's own mark, in its own colours, as their guidelines ask. */
function ProviderIcon({ id }: { id: string }) {
  if (id === 'google') {
    return (
      <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" aria-hidden>
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
        <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
      </svg>
    );
  }
  if (id === 'linkedin') {
    return (
      <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" aria-hidden>
        <path fill="#0A66C2" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286ZM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065Zm1.782 13.019H3.555V9h3.564v11.452ZM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003Z" />
      </svg>
    );
  }
  return <CircleUserRound className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />;
}

/**
 * "Or continue with": one button per outside account the server offers. Renders nothing when
 * there are none, so a page can always include it.
 *
 * @param verb the word that starts the label: "Continue" when signing in, "Sign up" for a new workspace
 */
export function ProviderButtons({ verb = 'Continue', disabled = false }: { verb?: string; disabled?: boolean }) {
  const { providers } = useSignInOptions();
  const [leavingFor, setLeavingFor] = useState<string | null>(null);

  if (providers.length === 0) return null;
  const single = providers.length === 1;

  return (
    <div className="animate-fade space-y-5">
      <Divider label={`or ${verb.toLowerCase()} with`} />
      <div className={cn('grid gap-3', !single && 'grid-cols-2')}>
        {providers.map((provider) => (
          <button
            key={provider.id}
            type="button"
            disabled={disabled || leavingFor !== null}
            aria-busy={leavingFor === provider.id || undefined}
            onClick={() => {
              setLeavingFor(provider.id);
              startProviderSignIn(provider.id);
            }}
            className="flex h-12 items-center justify-center gap-2.5 rounded-full border border-input bg-card text-md font-medium transition-[background-color,transform] hover:bg-muted active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60"
          >
            {leavingFor === provider.id
              ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
              : <ProviderIcon id={provider.id} />}
            <span>{single ? `${verb} with ${provider.name}` : <><span className="sr-only">{verb} with </span>{provider.name}</>}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
