import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Data table with hairline rows and no frame. Scrolls horizontally on narrow screens. */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />
    </div>
  );
}

export function THead(props: ComponentProps<'thead'>) {
  return <thead className="border-b" {...props} />;
}

export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn('whitespace-nowrap px-3 py-2.5 text-xs font-normal text-muted-foreground first:pl-0 last:pr-0', className)}
      {...props}
    />
  );
}

export function TBody(props: ComponentProps<'tbody'>) {
  return <tbody className="divide-y" {...props} />;
}

/** A row. An interactive row can be focused with Tab and opened with Enter, like a link. */
export function Tr({ className, interactive, onKeyDown, ...props }: ComponentProps<'tr'> & { interactive?: boolean }) {
  return (
    <tr
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (interactive && event.key === 'Enter' && event.target === event.currentTarget) event.currentTarget.click();
      }}
      className={cn(interactive && 'cursor-pointer outline-none hover:bg-background focus-visible:bg-background focus-visible:shadow-[inset_2px_0_0_hsl(var(--ring))]', className)}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('px-3 py-3.5 align-middle first:pl-0 last:pr-0', className)} {...props} />;
}
