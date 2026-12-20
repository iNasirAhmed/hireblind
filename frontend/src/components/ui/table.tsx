import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Dense data table. Wrap in a Card; scrolls horizontally on narrow screens. */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />
    </div>
  );
}

export function THead(props: ComponentProps<'thead'>) {
  return <thead className="border-b bg-muted/50" {...props} />;
}

export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn('whitespace-nowrap px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground', className)}
      {...props}
    />
  );
}

export function TBody(props: ComponentProps<'tbody'>) {
  return <tbody className="divide-y" {...props} />;
}

export function Tr({ className, interactive, ...props }: ComponentProps<'tr'> & { interactive?: boolean }) {
  return <tr className={cn(interactive && 'cursor-pointer hover:bg-muted/50', className)} {...props} />;
}

export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('px-4 py-3 align-middle', className)} {...props} />;
}
