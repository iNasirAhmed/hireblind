import type { ReactNode } from 'react';
import { Check, Eye, FileText, Gauge, Lock, Minus, RotateCcw, ShieldAlert } from 'lucide-react';
import { useCountUp, useInView } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { BarAvatar } from './Redaction';

/*
 * Small pictures of the product, built from the same shapes as the real screens. Most are
 * decoration and hidden from assistive technology; the text beside them carries the meaning.
 * The profile card is the exception: its "Reveal identity" button works, so a visitor can try
 * the one action the product is built around.
 */

/** The made-up person behind the sample candidate. */
const SAMPLE = { name: 'Priya Raman', initials: 'PR', email: 'priya.raman@example.com', phone: '+91 90000 00000' };

function Sheet({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-lg border bg-card p-4 text-foreground shadow-[0_1px_2px_hsl(var(--foreground)/0.05)]', className)}>{children}</div>;
}

/** A value that sits under a redaction bar until it is revealed. The bar slides off to the right. */
function Redactable({ value, width, revealed, order }: { value: string; width: string; revealed: boolean; order: number }) {
  return (
    <span className="relative block h-4">
      <span
        style={{ transitionDelay: revealed ? `${120 + order * 90}ms` : '0ms' }}
        className={cn('block truncate leading-4 text-foreground transition-opacity duration-300', revealed ? 'opacity-100' : 'opacity-0')}
      >
        {value}
      </span>
      <span
        style={{ transitionDelay: `${order * 90}ms` }}
        className={cn(
          'absolute left-0 top-1/2 h-2.5 origin-right -translate-y-1/2 rounded-sm bg-foreground/85 transition-[transform,opacity] duration-500 ease-out',
          width,
          revealed && 'scale-x-0 opacity-0',
        )}
      />
    </span>
  );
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

/**
 * An application as reviewers see it: a reference code, withheld identity, visible skills.
 * Pressing the button reveals the sample identity, the way an admin would in the product.
 */
export function ProfileVignette({ className, revealed = false, onToggle }: { className?: string; revealed?: boolean; onToggle?: () => void }) {
  return (
    <div className={cn('relative', className)}>
      <Sheet className="absolute -right-2 -top-2 w-full rotate-2 opacity-70">
        <div className="h-28" />
      </Sheet>
      <Sheet className="relative">
        <div aria-hidden>
          <div className="flex items-center gap-3">
            <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-border text-xs font-medium text-muted-foreground">
              <span className={cn('transition-opacity duration-300', revealed ? 'opacity-100 delay-200' : 'opacity-0')}>{SAMPLE.initials}</span>
              <span className={cn('absolute h-[22%] w-[72%] rounded-full bg-foreground transition-transform duration-500 ease-out', revealed && 'translate-x-[160%]')} />
            </span>
            <div className="min-w-0 flex-1">
              {/* Both labels share one grid cell, so the line is as wide as the longer one and never wraps. */}
              <p className="grid text-sm font-semibold">
                <span className={cn('col-start-1 row-start-1 whitespace-nowrap transition-opacity duration-300', revealed && 'opacity-0')}>Candidate 7KQ2MX</span>
                <span className={cn('col-start-1 row-start-1 whitespace-nowrap transition-opacity duration-300', revealed ? 'opacity-100 delay-200' : 'opacity-0')}>{SAMPLE.name}</span>
              </p>
              <p className="text-xs text-muted-foreground">6 years of experience</p>
            </div>
          </div>
          <dl className="mt-4 space-y-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-3"><dt className="w-12">Name</dt><dd className="min-w-0 flex-1"><Redactable value={SAMPLE.name} width="w-3/4" revealed={revealed} order={0} /></dd></div>
            <div className="flex items-center gap-3"><dt className="w-12">Email</dt><dd className="min-w-0 flex-1"><Redactable value={SAMPLE.email} width="w-full" revealed={revealed} order={1} /></dd></div>
            <div className="flex items-center gap-3"><dt className="w-12">Phone</dt><dd className="min-w-0 flex-1"><Redactable value={SAMPLE.phone} width="w-1/2" revealed={revealed} order={2} /></dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-3">
            <Chip>Java</Chip><Chip>Spring Boot</Chip><Chip>PostgreSQL</Chip><Chip>Kafka</Chip>
          </div>
        </div>

        {onToggle && (
          <>
            <button
              type="button"
              onClick={onToggle}
              className={cn(
                'mt-4 flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-[color,background-color,transform] active:scale-[0.98] [&_svg]:size-3.5',
                revealed ? 'bg-muted text-foreground hover:bg-border' : 'bg-foreground text-background hover:bg-foreground/85',
              )}
            >
              {revealed ? <><RotateCcw aria-hidden /> Hide again</> : <><Eye aria-hidden /> Reveal identity</>}
            </button>
            <p className="sr-only" role="status">
              {revealed ? `Sample identity revealed: ${SAMPLE.name}. The reveal was added to the audit log.` : ''}
            </p>
          </>
        )}
      </Sheet>
    </div>
  );
}

/** The match against a job: a score, and which required skills were and were not found. */
export function ScoreVignette({ className }: { className?: string }) {
  const circumference = 2 * Math.PI * 26;
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const shown = useCountUp(86, inView, 1100) ?? 0;
  return (
    <div ref={ref} className={cn('relative', className)} aria-hidden>
      <Sheet>
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 64 64" className="size-16 shrink-0 -rotate-90">
            <circle cx="32" cy="32" r="26" fill="none" strokeWidth="6" className="stroke-muted" />
            {shown > 0.5 && (
              <circle
                cx="32" cy="32" r="26" fill="none" strokeWidth="6" strokeLinecap="round"
                className="stroke-success"
                strokeDasharray={`${circumference * (shown / 100)} ${circumference}`}
              />
            )}
          </svg>
          <div>
            <p className="tabular text-3xl font-semibold leading-none">{Math.round(shown)}</p>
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

/**
 * The audit log for the sample candidate. Three entries show at a time; a reveal pushes a new
 * one in at the top and the oldest slides out of view, so the card never changes height.
 */
export function RevealVignette({ className, revealed = false }: { className?: string; revealed?: boolean }) {
  const entries: [ReactNode, string, string][] = [
    [<Eye className="size-3.5" />, 'Identity revealed', 'Just now'],
    [<Check className="size-3.5" />, 'Moved to shortlist', '13:47'],
    [<Gauge className="size-3.5" />, 'Scored 86 for the job', '09:16'],
    [<FileText className="size-3.5" />, 'Application received', '09:15'],
  ];
  return (
    <div className={cn('relative', className)} aria-hidden>
      <Sheet>
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Audit log</p>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3" /> Append-only</span>
        </div>
        <div className="mt-2 h-[132px] overflow-hidden">
          <ul className={cn('-mt-px text-xs transition-transform duration-500 ease-out', !revealed && '-translate-y-11')}>
            {entries.map(([icon, label, time], index) => (
              <li key={label} className="flex h-11 items-center gap-2.5 border-t">
                <span className={cn('flex size-6 items-center justify-center rounded-full', index === 0 ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground')}>{icon}</span>
                <span className={cn('flex-1', index === 0 && 'font-medium')}>{label}</span>
                <span className="tabular text-muted-foreground">{time}</span>
              </li>
            ))}
          </ul>
        </div>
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
