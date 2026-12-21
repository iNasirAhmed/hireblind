import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, EyeOff, Mail } from 'lucide-react';
import { Wordmark } from '@/components/ui/brand';
import { usePageTitle } from '@/lib/usePageTitle';
import { cn } from '@/lib/utils';
import { BarAvatar, FirstSeat, JoiningTheTeam, OneBehindBar, RankedBehindBar } from '@/components/illustrations/Redaction';

/** Fields and buttons on these pages are larger than in the workspace: one thing is asked at a time. */
export const authControl = 'h-12 rounded-lg px-4 text-md';
export const authButton = 'h-12 w-full text-md';

/* The small cards that sit on the picture: one piece of the product, about what the visitor is doing. */

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="animate-rise rounded-xl border bg-card p-4 shadow-overlay [animation-delay:650ms] [animation-fill-mode:backwards]">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function ShortlistNote() {
  const rows = [['58086F', 92], ['9A85C9', 88], ['151E6F', 81]] as const;
  return (
    <Note title="Shortlist, by match">
      <ul className="space-y-2.5">
        {rows.map(([reference, score]) => (
          <li key={reference} className="flex items-center gap-2.5 text-sm">
            <BarAvatar className="size-6" />
            <span className="tabular">Candidate {reference}</span>
            <span className="tabular ml-auto font-serif text-md">{score}</span>
          </li>
        ))}
      </ul>
    </Note>
  );
}

function StepsNote() {
  const steps = ['Create the workspace', 'Post a job, share one link', 'Invite your team'];
  return (
    <Note title="Three steps to a fair shortlist">
      <ol className="space-y-2.5">
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-2.5 text-sm">
            <span className={cn(
              'tabular flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium',
              index === 0 ? 'bg-foreground text-card' : 'border border-input text-muted-foreground',
            )}>
              {index === 0 ? <Check className="size-3" strokeWidth={2.5} aria-hidden /> : index + 1}
            </span>
            <span className={cn(index > 0 && 'text-muted-foreground')}>{step}</span>
          </li>
        ))}
      </ol>
    </Note>
  );
}

function LinkNote() {
  return (
    <Note title="On its way to your inbox">
      <p className="flex items-center gap-2.5 text-sm">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted"><Mail className="size-3.5" aria-hidden /></span>
        A link that works once
      </p>
      <p className="mt-2 pl-[34px] text-xs text-muted-foreground">Good for 30 minutes</p>
    </Note>
  );
}

function BlindNote() {
  return (
    <Note title="What you will see">
      <p className="flex items-center gap-2.5 text-sm">
        <BarAvatar className="size-6" />
        <span className="tabular">Candidate 58086F</span>
      </p>
      <p className="mt-2 flex items-center gap-1.5 pl-[34px] text-xs text-muted-foreground"><EyeOff className="size-3.5 shrink-0" aria-hidden /> Name stays hidden</p>
    </Note>
  );
}

/**
 * What the picture side says. Each page has its own scene: the picture, the note on it and the
 * line under it are about what the visitor is about to do, not a repeat of the home page.
 */
const SCENES = {
  signIn: {
    picture: RankedBehindBar,
    note: ShortlistNote,
    tagline: 'Back to the shortlist.',
    line: 'Candidates are ranked by how well they match the job. Who they are stays hidden until you choose to look.',
  },
  register: {
    picture: FirstSeat,
    note: StepsNote,
    tagline: 'A fair process, from the first hire.',
    line: 'The workspace belongs to your company alone, and you are its owner. It takes about a minute.',
  },
  recover: {
    picture: OneBehindBar,
    note: LinkNote,
    tagline: 'Back in, in a minute.',
    line: 'Your workspace, your team and your candidates are exactly as you left them.',
  },
  invite: {
    picture: JoiningTheTeam,
    note: BlindNote,
    tagline: 'You are joining a blind review.',
    line: 'Every candidate appears under a reference code. Your admin chose your role, and it sets what you can do.',
  },
} as const;

/**
 * Frame for the sign-in, registration and invitation pages: the picture on one half, and one
 * short form on the other. On a phone only the form is shown.
 *
 * @param title    the headline; wrap the word to stress in {@code <em>}
 * @param tabTitle the same in plain words, for the browser tab
 */
export function AuthLayout({
  scene,
  title,
  tabTitle,
  description,
  children,
  footer,
}: {
  scene: keyof typeof SCENES;
  title: ReactNode;
  tabTitle: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { picture: Picture, note: SceneNote, tagline, line } = SCENES[scene];
  usePageTitle(tabTitle);
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Stays in view while a long form scrolls beside it. */}
      <aside className="sticky top-0 hidden h-screen items-center justify-center border-r bg-background px-12 py-16 lg:flex xl:px-20">
        <div className="w-full max-w-[460px]">
          <div className="relative">
            <Picture className="w-full" />
            {/* Resting on the lower corner of the picture, clear of the people in it. */}
            <div className="absolute -bottom-24 right-0 w-[236px]"><SceneNote /></div>
          </div>
          <p className="mt-36 font-serif text-3xl tracking-tight">{tagline}</p>
          <p className="mt-3 max-w-sm text-base leading-7 text-muted-foreground">{line}</p>
        </div>
      </aside>

      <main className="flex flex-col bg-card px-6 py-8 sm:px-10">
        {/* Anchored to the top, not centred: the headline stays put when the form under it changes. */}
        <div className="mx-auto w-full max-w-[400px] flex-1 pb-10 sm:pt-[6vh] lg:pt-[13vh]">
          <Link to="/" aria-label="HireBlind home" className="inline-block"><Wordmark className="text-lg" /></Link>
          <h1 className="mt-10 text-balance font-serif text-4xl font-normal tracking-tight sm:mt-14 sm:text-5xl [&_em]:italic">{title}</h1>
          {description && <p className="mt-4 text-base leading-7 text-muted-foreground">{description}</p>}
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-10 text-sm text-muted-foreground">{footer}</p>}
        </div>
      </main>
    </div>
  );
}

/** Inline error for a failed form submission. */
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-danger/25 bg-danger-subtle px-3.5 py-2.5 text-sm text-danger">
      {message}
    </p>
  );
}

/** Inline confirmation, for good news that arrives with the page. */
export function FormNotice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg border border-success/25 bg-success-subtle px-3.5 py-2.5 text-sm text-success">
      {children}
    </p>
  );
}

export function Divider({ label = 'or' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground" role="separator">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** The address being signed in with, and a way back to change it. */
export function EmailChip({ email, onChange }: { email: string; onChange: () => void }) {
  return (
    <p className="flex items-center gap-3 rounded-lg border bg-background px-4 py-3 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{email}</span>
      <button type="button" onClick={onChange} className="shrink-0 font-medium text-brand hover:underline">Change</button>
    </p>
  );
}
