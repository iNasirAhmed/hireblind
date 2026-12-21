import type { ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

type ActionsMenuProps =
  | { label: string; trigger?: undefined; children: ReactNode }
  | { trigger: ReactNode; label?: undefined; children: ReactNode };

/**
 * A button that opens a small menu. With a `label` it is the "more actions" button used at the
 * end of a table row; with a `trigger`, the button given opens the menu instead, for one
 * control that offers a few related actions.
 */
export function ActionsMenu({ label, trigger, children }: ActionsMenuProps) {
  return (
    <DropdownMenu.Root>
      {trigger ? (
        <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      ) : (
        <DropdownMenu.Trigger
          aria-label={label}
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted data-[state=open]:text-foreground"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </DropdownMenu.Trigger>
      )}
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-52 animate-pop rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-overlay">
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function ActionsMenuItem({ onSelect, danger = false, children }: { onSelect: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn(
        'flex h-8 cursor-default select-none items-center gap-2.5 rounded-md px-2 text-sm outline-none data-[highlighted]:bg-muted [&_svg]:size-4',
        danger ? 'text-danger [&_svg]:text-danger' : '[&_svg]:text-muted-foreground',
      )}
    >
      {children}
    </DropdownMenu.Item>
  );
}
