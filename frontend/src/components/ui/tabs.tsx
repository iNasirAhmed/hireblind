import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Pill tab strip. Purely presentational: the parent owns which tab is active. */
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
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto">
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
                'flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors',
                active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-background hover:text-foreground'
              )}
            >
              {item.label}
              {item.count !== undefined && (
                <span className="tabular text-xs font-normal text-muted-foreground">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {trailing && <div>{trailing}</div>}
    </div>
  );
}
