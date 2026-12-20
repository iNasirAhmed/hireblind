import type { ReactNode } from 'react';

/** A key on the keyboard, as shown in shortcut hints. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-background px-1 font-sans text-xs font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}
