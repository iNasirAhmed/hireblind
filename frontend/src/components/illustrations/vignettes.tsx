import type { ReactNode } from 'react';
import { Check, Eye, FileText, Lock, Minus, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BarAvatar } from './Redaction';

/*
 * Small pictures of the product, built from the same shapes as the real screens. They are
 * decoration: every one is hidden from assistive technology and the text beside it carries
 * the meaning.
 */

function Sheet({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-lg border bg-card p-4 text-foreground shadow-[0_1px_2px_hsl(var(--foreground)/0.05)]', className)}>{children}</div>;
}

/** A solid bar standing in for text that has been withheld. */
function Redacted({ className }: { className?: string }) {
  return <span className={cn('block h-2.5 rounded-sm bg-foreground/85', className)} />;
}

function Chip({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'matched' | 'missing' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
        tone === 'matched' && 'border-success/25 bg-success-subtle text-success',
        tone === 'missing' && 'border-dashed text-muted-foreground',
      )}
    >
      {tone === 'matched' && <Check className="size-3" />}
      {tone === 'missing' && <Minus className="size-3" />}
      {children}
    </span>
  );
}

/** An application as reviewers see it: a reference code, withheld identity, visible skills. */
export function ProfileVignette({ className }: { className?: string }) {
  return (
    <div className={cn('relative', className)} aria-hidden>
      <Sheet className="absolute -right-2 -top-2 w-full rotate-2 opacity-70">
        <div className="h-28" />
      </Sheet>
      <Sheet className="relative">
        <div className="flex items-center gap-3">
          <BarAvatar className="size-10" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Candidate 7KQ2MX</p>
            <p className="text-xs text-muted-foreground">6 years of experience</p>
          </div>
        </div>
        <dl className="mt-4 space-y-2.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-3"><dt className="w-12">Name</dt><dd className="flex-1"><Redacted className="w-3/4" /></dd></div>
          <div className="flex items-center gap-3"><dt className="w-12">Email</dt><dd className="flex-1"><Redacted className="w-full" /></dd></div>
          <div className="flex items-center gap-3"><dt className="w-12">Phone</dt><dd className="flex-1"><Redacted className="w-1/2" /></dd></div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-3">
          <Chip>Java</Chip><Chip>Spring Boot</Chip><Chip>PostgreSQL</Chip><Chip>Kafka</Chip>
        </div>
      </Sheet>
    </div>
  );
}

/** The match against a job: a score, and which required skills were and were not found. */
export function ScoreVignette({ className }: { className?: string }) {
  const circumference = 2 * Math.PI * 26;
  return (
    <div className={cn('relative', className)} aria-hidden>
      <Sheet>
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 64 64" className="size-16 shrink-0 -rotate-90">
            <circle cx="32" cy="32" r="26" fill="none" strokeWidth="6" className="stroke-muted" />
            <circle
              cx="32" cy="32" r="26" fill="none" strokeWidth="6" strokeLinecap="round"
              className="stroke-success"
              strokeDasharray={`${circumference * 0.86} ${circumference}`}
            />
          </svg>
          <div>
            <p className="tabular text-3xl font-semibold leading-none">86</p>
            <p className="mt-1 text-xs text-muted-foreground">Match for Backend Engineer</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Chip tone="matched">Java</Chip>
          <Chip tone="matched">Spring Boot</Chip>
          <Chip tone="matched">PostgreSQL</Chip>
          <Chip tone="missing">Kubernetes</Chip>
        </div>
      </Sheet>
      <Sheet className="ml-8 mt-3 flex items-center gap-2.5 py-3">
        <ShieldAlert className="size-4 shrink-0 text-warning" />
        <p className="text-xs"><span className="font-medium">Flagged for review.</span> <span className="text-muted-foreground">Hidden instructions removed.</span></p>
      </Sheet>
    </div>
  );
}

/** A reveal, and the audit entries it leaves behind. */
export function RevealVignette({ className }: { className?: string }) {
  const entries: [ReactNode, string, string][] = [
    [<Eye className="size-3.5" />, 'Identity revealed', '14:02'],
    [<Check className="size-3.5" />, 'Moved to shortlist', '13:47'],
    [<FileText className="size-3.5" />, 'Application received', '09:15'],
  ];
  return (
    <div className={cn('relative', className)} aria-hidden>
      <Sheet>
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Audit log</p>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3" /> Append-only</span>
        </div>
        <ul className="mt-3 divide-y text-xs">
          {entries.map(([icon, label, time], index) => (
            <li key={label} className="flex items-center gap-2.5 py-2.5">
              <span className={cn('flex size-6 items-center justify-center rounded-full', index === 0 ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground')}>{icon}</span>
              <span className={cn('flex-1', index === 0 && 'font-medium')}>{label}</span>
              <span className="tabular text-muted-foreground">{time}</span>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}

/** Company workspaces side by side, each closed off from the next. */
export function WorkspacesSpot({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-end gap-2', className)} aria-hidden>
      {['h-20', 'h-28', 'h-16'].map((height) => (
        <div key={height} className={cn('flex w-16 flex-col justify-end gap-1.5 rounded-md border bg-card p-2', height)}>
          <span className="h-1.5 w-full rounded-full bg-foreground/20" />
          <span className="h-1.5 w-2/3 rounded-full bg-foreground/20" />
          <Lock className="mt-1 size-3.5 text-muted-foreground" />
        </div>
      ))}
    </div>
  );
}

/** The four roles, widest permissions at the top. */
export function RolesSpot({ className }: { className?: string }) {
  const roles: [string, string][] = [['Owner', 'w-full'], ['Admin', 'w-10/12'], ['Recruiter', 'w-8/12'], ['Interviewer', 'w-6/12']];
  return (
    <div className={cn('w-44 space-y-1.5', className)} aria-hidden>
      {roles.map(([role, width], index) => (
        <div key={role} className={cn('rounded-md px-2.5 py-1 text-xs font-medium', width, index === 0 ? 'bg-foreground text-background' : 'bg-muted text-foreground')}>{role}</div>
      ))}
    </div>
  );
}

/** A resume with one line struck out: the instruction that was aimed at the scoring model. */
export function GuardSpot({ className }: { className?: string }) {
  return (
    <div className={cn('w-40 rounded-md border bg-card p-3', className)} aria-hidden>
      <div className="space-y-2">
        <span className="block h-1.5 w-full rounded-full bg-foreground/20" />
        <span className="block h-1.5 w-4/5 rounded-full bg-foreground/20" />
        <span className="relative block h-1.5 w-full rounded-full bg-warning/50">
          <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-foreground" />
        </span>
        <span className="block h-1.5 w-3/5 rounded-full bg-foreground/20" />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-warning"><ShieldAlert className="size-3.5" /> 1 line removed</p>
    </div>
  );
}

/** Shortlist places, then the reserves that move up when someone drops out. */
export function ShortlistSpot({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-1.5', className)} aria-hidden>
      {[0, 1, 2].map((slot) => <BarAvatar key={slot} className="size-9" />)}
      <span className="mx-1 h-6 w-px bg-border" />
      {[0, 1].map((slot) => <span key={slot} className="size-9 rounded-full border-2 border-dashed border-input" />)}
    </div>
  );
}
