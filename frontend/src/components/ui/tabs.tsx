import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Underlined tab strip. Purely presentational: the parent owns which tab is active. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  trailing,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b">
      <div role="tablist" aria-label={label} className="-mb-px flex gap-5 overflow-x-auto">
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              className={cn(
                'flex items-center gap-1.5 whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 text-sm font-medium transition-colors',
                active ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {item.label}
              {item.count !== undefined && (
                <span className={cn('tabular rounded px-1.5 text-xs', active ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground')}>
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {trailing && <div className="pb-2">{trailing}</div>}
    </div>
  );
}
