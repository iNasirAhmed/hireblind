import { useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

export interface Column {
  /** What this column stands for, as shown in its tooltip and in the table. */
  name: string;
  value: number;
}

/**
 * Columns from a shared baseline, in one ink. The tallest column carries its number; every
 * column's figure is available on hover, with the arrow keys, and in a table for screen readers.
 */
export function ColumnChart({
  columns,
  unit,
  label,
  axisLabels,
  minScale = 4,
}: {
  columns: Column[];
  /** Singular and plural noun for the values, e.g. ['application', 'applications']. */
  unit: [string, string];
  /** What the chart shows, for assistive technology and the table caption. */
  label: string;
  /** Labels spread evenly under the plot. Without them, each column is labelled with its name. */
  axisLabels?: string[];
  /** The plot never scales to fewer than this, so a single item does not fill the chart. */
  minScale?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const last = columns.length - 1;
  const peak = Math.max(0, ...columns.map((column) => column.value));
  const scale = Math.max(peak, minScale);
  const peakIndex = columns.findIndex((column) => column.value === peak);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setActive((current) => Math.max(0, Math.min(last, (current ?? last) + (event.key === 'ArrowLeft' ? -1 : 1))));
  };

  return (
    <>
      <div
        role="group"
        tabIndex={0}
        aria-label={`Chart: ${label}. Use the left and right arrow keys to read each column; the same figures follow in a table.`}
        onKeyDown={onKeyDown}
        onFocus={() => setActive((current) => current ?? last)}
        onBlur={() => setActive(null)}
        className="mt-8 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card"
      >
        <div className="relative flex h-36 items-end border-b">
          {/* One quiet reference line at the top of the scale. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed" aria-hidden />
          <span className="tabular pointer-events-none absolute -top-5 left-0 text-xs text-muted-foreground" aria-hidden>{scale}</span>

          {columns.map((column, index) => {
            const height = (column.value / scale) * 100;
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
                      index < 2 && columns.length > 6 ? 'left-0' : index > last - 2 && columns.length > 6 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                    )}
                    style={{ bottom: `calc(${height}% + 6px)` }}
                  >
                    <span className="tabular text-sm font-semibold text-foreground">{column.value}</span>
                    {isActive && <span className="text-muted-foreground"> {column.value === 1 ? unit[0] : unit[1]} · {column.name}</span>}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className={cn('mt-2 flex text-xs text-muted-foreground', axisLabels && 'justify-between')} aria-hidden>
          {axisLabels
            ? axisLabels.map((text) => <span key={text}>{text}</span>)
            : columns.map((column) => <span key={column.name} className="tabular flex-1 text-center">{column.name}</span>)}
        </div>
      </div>

      <table className="sr-only">
        <caption>{label}</caption>
        <thead><tr><th scope="col">Column</th><th scope="col">{unit[1]}</th></tr></thead>
        <tbody>
          {columns.map((column) => <tr key={column.name}><th scope="row">{column.name}</th><td>{column.value}</td></tr>)}
        </tbody>
      </table>
    </>
  );
}
