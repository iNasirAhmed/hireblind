import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/brand';

const STEPS = [
  ['Post a job', 'Describe the role and list the skills that matter. Share one application link.'],
  ['Applications are anonymised', 'Each resume is read automatically. Name, contact details and profile links are separated out and each candidate gets an alias.'],
  ['Review on merit', 'Your team sees skills, experience and a match score against the job, with matched and missing skills listed.'],
  ['Reveal when you decide', 'An owner or admin reveals a shortlisted candidate. The reveal is written to an audit log that cannot be changed.'],
];

const DETAILS = [
  ['Separate workspaces', 'Every company’s jobs, candidates and audit log are isolated from every other company’s.'],
  ['Roles that match the work', 'Owners and admins manage jobs and reveal identities. Recruiters shortlist. Interviewers can only view.'],
  ['Guarded against manipulation', 'Hidden instructions aimed at the scoring model are stripped before scoring, and the application is flagged for a human.'],
  ['A shortlist with backups', 'Set the number of vacancies and reserves. When a shortlisted candidate drops out, the next one moves up.'],
];

export default function LandingPage() {
  const signedIn = !!useAuthStore((state) => state.accessToken);

  return (
    <div className="min-h-screen bg-card">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Wordmark />
          <nav className="flex items-center gap-2" aria-label="Account">
            {signedIn ? (
              <Button asChild variant="primary" size="sm"><Link to="/dashboard">Open workspace</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm"><Link to="/login">Sign in</Link></Button>
                <Button asChild variant="primary" size="sm"><Link to="/register">Create workspace</Link></Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
          <h1 className="max-w-3xl text-4xl sm:text-5xl">Shortlist candidates on what they can do, before you know who they are.</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            HireBlind hides names, photos and contact details during screening. Your team compares skills and experience, and identity is revealed only by a deliberate, recorded decision.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild variant="primary" size="lg">
              <Link to={signedIn ? '/dashboard' : '/register'}>{signedIn ? 'Open workspace' : 'Create a workspace'} <ArrowRight /></Link>
            </Button>
            {!signedIn && <Button asChild size="lg"><Link to="/login">Sign in</Link></Button>}
          </div>
        </section>

        <section className="border-y bg-background" aria-labelledby="how">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
            <h2 id="how" className="text-2xl">How it works</h2>
            <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {STEPS.map(([title, body], index) => (
                <li key={title} className="flex gap-4">
                  <span className="tabular flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-sm font-medium">{index + 1}</span>
                  <div>
                    <h3 className="text-base">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6" aria-labelledby="details">
          <h2 id="details" className="text-2xl">Built for a hiring team</h2>
          <dl className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {DETAILS.map(([title, body]) => (
              <div key={title} className="border-t pt-4">
                <dt className="text-base font-semibold">{title}</dt>
                <dd className="mt-1 text-sm leading-6 text-muted-foreground">{body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>HireBlind</span>
          <span>Blind screening for fairer shortlists.</span>
        </div>
      </footer>
    </div>
  );
}
