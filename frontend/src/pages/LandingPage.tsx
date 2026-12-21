import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { ThemeSwitch } from '@/components/ui/theme';
import { Appear } from '@/components/ui/appear';
import { Wordmark } from '@/components/ui/brand';
import { PeopleBehindBar } from '@/components/illustrations/Redaction';
import {
  GuardSpot, ProfileVignette, RevealVignette, RolesSpot, ScoreVignette, ShortlistSpot, WorkspacesSpot,
} from '@/components/illustrations/vignettes';
import { cn } from '@/lib/utils';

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
/**
 * The three product cards. They share one piece of state: revealing the sample candidate on
 * the first card writes an entry into the audit log on the third.
 */
function ReviewerCards() {
  const [revealed, setRevealed] = useState(false);
  const panels: { title: string; body: string; picture: ReactNode }[] = [
    {
      title: revealed ? 'Identity revealed' : 'Identity withheld',
      body: revealed
        ? 'An owner or admin chose to see who this is. In the product a reveal is permanent.'
        : 'Name, contact details and profile links are separated from the resume as it arrives.',
      picture: <ProfileVignette revealed={revealed} onToggle={() => setRevealed((current) => !current)} />,
    },
    { title: 'Scored against the job', body: 'Each application is matched to the skills you asked for, with the gaps shown.', picture: <ScoreVignette /> },
    {
      title: 'Every reveal recorded',
      body: revealed
        ? 'The reveal you just made is now the first line of the log, and it cannot be edited.'
        : 'Revealing a candidate is a deliberate step, written to a log that cannot be edited.',
      picture: <RevealVignette revealed={revealed} />,
    },
  ];
  return (
    <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
      {panels.map((panel, index) => (
        <Appear key={index} delay={index * 90}>
          <figure>
            <div className="flex min-h-[344px] items-center rounded-lg bg-background p-6">
              <div className="mx-auto w-full max-w-[270px]">{panel.picture}</div>
            </div>
            <figcaption className="mt-5">
              <h3 className="text-md">{panel.title}</h3>
              <p className="mt-1 min-h-12 text-sm leading-6 text-muted-foreground">{panel.body}</p>
            </figcaption>
          </figure>
        </Appear>
      ))}
    </div>
  );
}

export default function LandingPage() {
  const signedIn = !!useAuthStore((state) => state.accessToken);
  const primaryTarget = signedIn ? '/dashboard' : '/register';
  const primaryLabel = signedIn ? 'Open workspace' : 'Create a workspace';

  return (
    <div className="min-h-screen bg-card">
      <header className="flex h-16 items-center justify-between gap-3 px-5 sm:h-20 sm:px-8">
        <Wordmark className="text-lg [&_svg]:size-8 sm:gap-2.5 sm:text-xl sm:[&_svg]:size-9" />
        <nav className="flex items-center gap-4 whitespace-nowrap text-md sm:gap-6" aria-label="Account">
          {signedIn ? (
            <Link to="/dashboard" className="hover:underline hover:underline-offset-4">Open workspace</Link>
          ) : (
            <>
              <Link to="/login" className="hover:underline hover:underline-offset-4">Sign in</Link>
              <Link to="/register" className="hidden hover:underline hover:underline-offset-4 sm:inline">Create workspace</Link>
            </>
          )}
          <ThemeSwitch />
        </nav>
      </header>

      <main>
        <section className={cn(CONTAINER, 'pb-24 pt-10 text-center sm:pt-16')}>
          <PeopleBehindBar className="mx-auto w-full max-w-[440px]" />

          <p className="mt-12 animate-rise text-lg font-semibold [animation-delay:500ms]">HireBlind</p>
          <h1 className={cn(DISPLAY, 'mx-auto mt-3 max-w-3xl animate-rise text-4xl [animation-delay:600ms] sm:text-6xl')}>Skills first, names later</h1>
          <p className="mx-auto mt-5 max-w-xl animate-rise text-lg text-muted-foreground [animation-delay:700ms]">
            Blind screening for hiring teams. Identity stays hidden until you decide to reveal it.
          </p>
          <div className="mt-8 flex animate-rise flex-wrap justify-center gap-3 [animation-delay:800ms]">
            <Button asChild variant="primary" size="lg"><Link to={primaryTarget}>{primaryLabel}</Link></Button>
            {!signedIn && <Button asChild variant="soft" size="lg"><Link to="/login">Sign in</Link></Button>}
          </div>
        </section>

        <section className="border-t" aria-labelledby="see">
          <div className={cn(CONTAINER, 'py-24')}>
            <h2 id="see" className={cn(DISPLAY, 'text-center text-3xl sm:text-4xl')}>What your reviewers see</h2>
            <p className="mx-auto mt-4 max-w-md text-center text-md text-muted-foreground">Try it: reveal the sample candidate and watch the audit log.</p>
            <ReviewerCards />
          </div>
        </section>

        <section className="border-t" aria-labelledby="how">
          <div className={cn(CONTAINER, 'py-24')}>
            <h2 id="how" className={cn(DISPLAY, 'text-center text-3xl sm:text-4xl')}>How it works</h2>
            <ol className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, body], index) => (
                <li key={title}>
                  <Appear delay={index * 90} className="border-t pt-5">
                    <span className={cn(DISPLAY, 'tabular text-2xl text-muted-foreground')}>{index + 1}</span>
                    <h3 className="mt-3 text-md">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
                  </Appear>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t" aria-labelledby="details">
          <div className={cn(CONTAINER, 'py-24')}>
            <h2 id="details" className={cn(DISPLAY, 'text-center text-3xl sm:text-4xl')}>Built for a hiring team</h2>
            <div className="mt-14 grid gap-5 md:grid-cols-2">
              {FEATURES.map((feature, index) => (
                <Appear key={feature.title} delay={(index % 2) * 90}>
                  <article className="flex h-full min-h-[230px] flex-col justify-between gap-8 rounded-lg bg-background p-7">
                    <div className="max-w-sm">
                      <h3 className="text-lg">{feature.title}</h3>
                      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{feature.body}</p>
                    </div>
                    <div className="flex justify-end">{feature.picture}</div>
                  </article>
                </Appear>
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
