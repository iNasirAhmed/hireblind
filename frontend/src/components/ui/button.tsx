/* eslint-disable react-refresh/only-export-components */
import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border text-sm font-medium transition-[color,background-color,border-color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
        secondary: 'border-input bg-card text-foreground hover:bg-muted',
        soft: 'border-transparent bg-muted text-foreground hover:bg-border',
        ghost: 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
        danger: 'border-danger bg-danger text-card hover:bg-danger/90',
        'danger-outline': 'border-input bg-card text-danger hover:border-danger/40 hover:bg-danger-subtle',
        link: 'h-auto border-transparent p-0 text-brand underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 px-3.5',
        md: 'h-9 px-4',
        lg: 'h-11 px-6 text-md',
        icon: 'size-8',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  }
);

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Shows a spinner and disables the button while an action is in flight. */
    loading?: boolean;
  };

function Button({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), variant === 'link' && 'h-auto', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
          {children}
        </>
      ) : (
        children
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
