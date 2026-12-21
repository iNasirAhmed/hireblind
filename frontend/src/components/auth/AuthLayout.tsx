import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from '@/components/ui/brand';
import { usePageTitle } from '@/lib/usePageTitle';
import { FirstSeat, JoiningTheTeam, OneBehindBar, RankedBehindBar } from '@/components/illustrations/Redaction';

/**
 * What the side panel says. Each page has its own scene: the picture, the line and the points
 * are about what the visitor is about to do, not a repeat of the home page.
 */
const SCENES = {
  signIn: {
    picture: RankedBehindBar,
    tagline: 'Back to the shortlist',
    points: [
      ['Ranked on merit', 'Candidates are ordered by how well they match the job, not by who they are.'],
      ['Nothing revealed by accident', 'A name appears only when an owner or admin chooses to reveal it.'],
      ['Every decision on record', 'Shortlists, rejections and reveals are kept in the audit log.'],
    ],
  },
  register: {
    picture: FirstSeat,
    tagline: 'A fair process, from the first hire',
    points: [
      ['Create the workspace', 'It belongs to your company alone. You are its owner.'],
      ['Post a job and share one link', 'Applications are anonymised and scored as they arrive.'],
      ['Invite your team', 'Recruiters shortlist and interviewers view. Each role gets only the access it needs.'],
    ],
  },
  recover: {
    picture: OneBehindBar,
    tagline: 'Back in, in a minute',
    points: [
      ['A link, not a question', 'We email a link to the address on your account. Nobody is asked for a pet name.'],
      ['It works once', 'The link is good for 30 minutes and stops working as soon as it is used.'],
      ['Nothing else changes', 'Your workspace, your team and your candidates are exactly as you left them.'],
    ],
  },
  invite: {
    picture: JoiningTheTeam,
    tagline: 'You are joining a blind review',
    points: [
      ['You will see skills, not names', 'Every candidate appears under a reference code until an admin reveals them.'],
      ['Your role sets what you can do', 'Your admin chose it when they invited you. It is shown in your account menu.'],
      ['Notes stay inside the team', 'What you write about a candidate is visible to your hiring team only.'],
    ],
  },
} as const;

/** Two-column frame for sign-in, registration and invitation pages. */
export function AuthLayout({
  scene,
  title,
  description,
  children,
  footer,
}: {
  scene: keyof typeof SCENES;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { picture: Picture, tagline, points } = SCENES[scene];
  usePageTitle(title);
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
      <main className="flex flex-col bg-card px-6 py-8 sm:px-10">
        <Link to="/" aria-label="HireBlind home"><Wordmark /></Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="font-serif text-4xl font-normal">{title}</h1>
          {description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}
          <div className="mt-6">{children}</div>
          {footer && <p className="mt-6 text-sm text-muted-foreground">{footer}</p>}
        </div>
      </main>

      <aside className="hidden flex-col justify-center border-l bg-background px-12 py-12 lg:flex">
        <Picture className="w-full max-w-[300px]" />
        <p className="mt-12 font-serif text-3xl tracking-tight">{tagline}</p>
        <ol className="mt-8 space-y-5">
          {points.map(([heading, body], index) => (
            <li key={heading} className="flex gap-4 border-t pt-4">
              {scene === 'register' && <span className="tabular font-serif text-lg text-muted-foreground">{index + 1}</span>}
              <div>
                <p className="text-sm font-medium">{heading}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}

/** Inline error for a failed form submission. */
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/25 bg-danger-subtle px-3 py-2 text-sm text-danger">
      {message}
    </p>
  );
}

export function GoogleButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 w-full items-center justify-center gap-2 rounded-full border border-input bg-card text-sm font-medium hover:bg-muted disabled:opacity-50"
    >
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
        <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
      </svg>
      {label}
    </button>
  );
}

export function Divider() {
  return (
    <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground" role="separator">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
