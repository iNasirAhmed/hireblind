import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { ThemeSwitch } from '@/components/ui/theme';
import { Wordmark } from '@/components/ui/brand';
import { PeopleBehindBar } from '@/components/illustrations/Redaction';
import {
  GuardSpot, ProfileVignette, RevealVignette, RolesSpot, ScoreVignette, ShortlistSpot, WorkspacesSpot,
} from '@/components/illustrations/vignettes';
import { cn } from '@/lib/utils';

const PANELS: { title: string; body: string; picture: ReactNode }[] = [
  { title: 'Identity withheld', body: 'Name, contact details and profile links are separated from the resume as it arrives.', picture: <ProfileVignette /> },
  { title: 'Scored against the job', body: 'Each application is matched to the skills you asked for, with the gaps shown.', picture: <ScoreVignette /> },
  { title: 'Every reveal recorded', body: 'Revealing a candidate is a deliberate step, written to a log that cannot be edited.', picture: <RevealVignette /> },
];

const STEPS: [string, string][] = [
  ['Post a job', 'Describe the role and list the skills that matter. Share one application link.'],
  ['Applications are anonymised', 'Each resume is read automatically and the candidate is given a reference code.'],
  ['Review on merit', 'Your team sees skills, experience and a match score against the job.'],
  ['Reveal when you decide', 'An owner or admin reveals a shortlisted candidate, and the reveal is logged.'],
];

const FEATURES: { title: string; body: string; picture: ReactNode }[] = [
  { title: 'Separate workspaces', body: 'Every company’s jobs, candidates and audit log are isolated from every other company’s.', picture: <WorkspacesSpot /> },
  { title: 'Guarded against manipulation', body: 'Hidden instructions aimed at the scoring model are stripped before scoring, and the application is flagged for a human.', picture: <GuardSpot /> },
  { title: 'Roles that match the work', body: 'Owners and admins manage jobs and reveal identities. Recruiters shortlist. Interviewers can only view.', picture: <RolesSpot /> },
  { title: 'A shortlist with backups', body: 'Set the number of vacancies and reserves. When a shortlisted candidate drops out, the next one moves up.', picture: <ShortlistSpot /> },
];

const CONTAINER = 'mx-auto max-w-5xl px-5 sm:px-8';
const DISPLAY = 'font-serif font-normal tracking-tight';
export default function LandingPage() {
  const signedIn = !!useAuthStore((state) => state.accessToken);
  const primaryTarget = signedIn ? '/dashboard' : '/register';
  const primaryLabel = signedIn ? 'Open workspace' : 'Create a workspace';

  return (
    <div className="min-h-screen bg-card">
      <header className="flex h-20 items-center justify-between px-5 sm:px-8">
        <Wordmark className="gap-2.5 text-xl [&_svg]:size-9" />
        <nav className="flex items-center gap-6 text-md" aria-label="Account">
          {signedIn ? (
            <Link to="/dashboard" className="hover:underline hover:underline-offset-4">Open workspace</Link>
          ) : (
            <>
              <Link to="/login" className="hover:underline hover:underline-offset-4">Sign in</Link>
              <Link to="/register" className="hover:underline hover:underline-offset-4">Create workspace</Link>
            </>
          )}
          <ThemeSwitch />
        </nav>
      </header>

      <main>
        <section className={cn(CONTAINER, 'pb-24 pt-10 text-center sm:pt-16')}>
          <PeopleBehindBar className="mx-auto w-full max-w-[440px]" />

          <p className="mt-12 text-lg font-semibold">HireBlind</p>
          <h1 className={cn(DISPLAY, 'mx-auto mt-3 max-w-3xl text-4xl sm:text-6xl')}>Skills first, names later</h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            Blind screening for hiring teams. Identity stays hidden until you decide to reveal it.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="primary" size="lg"><Link to={primaryTarget}>{primaryLabel}</Link></Button>
            {!signedIn && <Button asChild variant="soft" size="lg"><Link to="/login">Sign in</Link></Button>}
          </div>
        </section>

        <section className="border-t" aria-labelledby="see">
          <div className={cn(CONTAINER, 'py-24')}>
            <h2 id="see" className={cn(DISPLAY, 'text-center text-3xl sm:text-4xl')}>What your reviewers see</h2>
            <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
              {PANELS.map((panel) => (
                <figure key={panel.title}>
                  <div className="flex min-h-[290px] items-center rounded-lg bg-background p-6">
                    <div className="mx-auto w-full max-w-[270px]">{panel.picture}</div>
                  </div>
                  <figcaption className="mt-5">
                    <h3 className="text-md">{panel.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{panel.body}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t" aria-labelledby="how">
          <div className={cn(CONTAINER, 'py-24')}>
            <h2 id="how" className={cn(DISPLAY, 'text-center text-3xl sm:text-4xl')}>How it works</h2>
            <ol className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, body], index) => (
                <li key={title} className="border-t pt-5">
                  <span className={cn(DISPLAY, 'tabular text-2xl text-muted-foreground')}>{index + 1}</span>
                  <h3 className="mt-3 text-md">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t" aria-labelledby="details">
          <div className={cn(CONTAINER, 'py-24')}>
            <h2 id="details" className={cn(DISPLAY, 'text-center text-3xl sm:text-4xl')}>Built for a hiring team</h2>
            <div className="mt-14 grid gap-5 md:grid-cols-2">
              {FEATURES.map((feature) => (
                <article key={feature.title} className="flex min-h-[230px] flex-col justify-between gap-8 rounded-lg bg-background p-7">
                  <div className="max-w-sm">
                    <h3 className="text-lg">{feature.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{feature.body}</p>
                  </div>
                  <div className="flex justify-end">{feature.picture}</div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t">
          <div className={cn(CONTAINER, 'py-24 text-center')}>
            <h2 className={cn(DISPLAY, 'mx-auto max-w-2xl text-3xl sm:text-5xl')}>See the candidate before you see the name</h2>
            <div className="mt-8 flex justify-center">
              <Button asChild variant="primary" size="lg"><Link to={primaryTarget}>{primaryLabel}</Link></Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="flex flex-col gap-2 px-5 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>HireBlind</span>
          <span>Blind screening for fairer shortlists.</span>
        </div>
      </footer>
    </div>
  );
}
