import { useMemo, useState, type KeyboardEvent } from 'react';
import type { Submission } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui/page';
import { cn } from '@/lib/utils';

const DAYS = 14;
/** The plot never scales to fewer than this, so one application does not fill the chart. */
const MIN_SCALE = 4;

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const dayLabel = (date: Date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * Applications received per day over the last two weeks. One series, so one ink: columns grow
 * from a shared baseline, the busiest day carries its number, and every day's figure is
 * available on hover, with the arrow keys, and in a table for screen readers.
 */
export function ApplicationsChart({ submissions }: { submissions: Pick<Submission, 'receivedAt'>[] }) {
  const [active, setActive] = useState<number | null>(null);

  const days = useMemo(() => {
    const counts = new Map<string, number>();
    for (const submission of submissions) {
      if (!submission.receivedAt) continue;
      const key = dayKey(new Date(submission.receivedAt));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from({ length: DAYS }, (_, index) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (DAYS - 1 - index));
      return { date, count: counts.get(dayKey(date)) ?? 0 };
    });
  }, [submissions]);

  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(...days.map((day) => day.count));
  const scale = Math.max(peak, MIN_SCALE);
  const peakIndex = days.findIndex((day) => day.count === peak);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setActive((current) => {
      const from = current ?? DAYS - 1;
      return Math.max(0, Math.min(DAYS - 1, from + (event.key === 'ArrowLeft' ? -1 : 1)));
    });
  };

  return (
    <Card>
      <CardHeader
        title="Applications"
        description={`Received per day over the last ${DAYS} days.`}
        actions={<p className="text-sm text-muted-foreground"><span className="tabular font-medium text-foreground">{total}</span> in this period</p>}
      />

      <div
        role="group"
        tabIndex={0}
        aria-label="Chart of applications per day. Use the left and right arrow keys to read each day; the same figures follow in a table."
        onKeyDown={onKeyDown}
        onFocus={() => setActive((current) => current ?? DAYS - 1)}
        onBlur={() => setActive(null)}
        className="mt-8 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card"
      >
        <div className="relative flex h-36 items-end border-b">
          {/* One quiet reference line at the top of the scale. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed" aria-hidden />
          <span className="tabular pointer-events-none absolute -top-5 left-0 text-xs text-muted-foreground" aria-hidden>{scale}</span>

          {days.map((day, index) => {
            const height = (day.count / scale) * 100;
            const isActive = active === index;
            return (
              <div
                key={index}
                className="relative flex h-full flex-1 items-end justify-center"
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive((current) => (current === index ? null : current))}
                aria-hidden
              >
                {isActive && <span className="absolute inset-y-0 w-full max-w-10 rounded-t-md bg-background" />}
                <span
                  className={cn(
                    'relative w-full max-w-6 origin-bottom animate-grow-up rounded-t-[4px] bg-foreground transition-opacity',
                    active !== null && !isActive && 'opacity-35',
                  )}
                  style={{ height: `${height}%`, animationDelay: `${index * 30}ms` }}
                />
                {(isActive || (active === null && index === peakIndex && peak > 0)) && (
                  <span
                    className={cn(
                      'pointer-events-none absolute z-10 whitespace-nowrap text-xs',
                      isActive && 'rounded-md border bg-popover px-2.5 py-1.5 shadow-overlay',
                      index < 2 ? 'left-0' : index > DAYS - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                    )}
                    style={{ bottom: `calc(${height}% + 6px)` }}
                  >
                    <span className="tabular text-sm font-semibold text-foreground">{day.count}</span>
                    {isActive && <span className="text-muted-foreground"> {day.count === 1 ? 'application' : 'applications'} · {dayLabel(day.date)}</span>}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground" aria-hidden>
          <span>{dayLabel(days[0].date)}</span>
          <span>{dayLabel(days[Math.floor(DAYS / 2)].date)}</span>
          <span>Today</span>
        </div>
      </div>

      <table className="sr-only">
        <caption>Applications received per day, last {DAYS} days</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Applications</th></tr></thead>
        <tbody>
          {days.map((day, index) => <tr key={index}><th scope="row">{dayLabel(day.date)}</th><td>{day.count}</td></tr>)}
        </tbody>
      </table>
    </Card>
  );
}
