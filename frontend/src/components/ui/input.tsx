import * as React from 'react';
import { Select as SelectPrimitive } from 'radix-ui';
import { Check, ChevronDown, CircleAlert } from 'lucide-react';
import { FormErrorsContext, useFieldError } from '@/lib/formErrors';
import { cn } from '@/lib/utils';

export const controlClasses =
  'w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 hover:border-foreground/30 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20';

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  const invalid = !!useFieldError(props.id);
  return <input aria-invalid={invalid || undefined} className={cn(controlClasses, 'h-9', className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  const invalid = !!useFieldError(props.id);
  return <textarea aria-invalid={invalid || undefined} className={cn(controlClasses, 'min-h-[88px] py-2 leading-6', className)} {...props} />;
}

interface Option {
  value: string;
  label: React.ReactNode;
  disabled: boolean;
}

// The menu library does not allow an empty value, so "" travels under this name.
const EMPTY = '__empty__';

/** Reads <option> children, so a dropdown is written the same way as a native select. */
function readOptions(children: React.ReactNode): Option[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement(child)) return [];
    const props = child.props as { value?: string; disabled?: boolean; children?: React.ReactNode };
    if (child.type === React.Fragment) return readOptions(props.children);
    const text = typeof props.children === 'string' ? props.children : String(props.children ?? '');
    return [{ value: props.value ?? text, label: props.children, disabled: !!props.disabled }];
  });
}

type SelectProps = {
  id?: string;
  value: string;
  /** Called with the same shape a native select gives, so pages read `event.target.value`. */
  onChange: (event: { target: { value: string } }) => void;
  children: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
};

/**
 * Dropdown with our own menu in place of the operating system's. An option that is disabled
 * and has an empty value is treated as the placeholder, as in a native select.
 */
export function Select({ id, value, onChange, children, required, disabled, className, ...props }: SelectProps) {
  const options = readOptions(children);
  const placeholder = options.find((option) => option.value === '' && option.disabled);
  const items = options.filter((option) => option !== placeholder);
  const { clear } = React.useContext(FormErrorsContext);
  const invalid = !!useFieldError(id);
  const showsPlaceholder = !!placeholder && value === '';

  return (
    <SelectPrimitive.Root
      value={showsPlaceholder ? undefined : value === '' ? EMPTY : value}
      onValueChange={(next) => {
        if (id) clear(id);
        onChange({ target: { value: next === EMPTY ? '' : next } });
      }}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        data-select
        data-required={required || undefined}
        data-empty={value === '' || undefined}
        aria-invalid={invalid || undefined}
        aria-label={props['aria-label']}
        className={cn(controlClasses, 'flex h-9 items-center justify-between gap-2 text-left data-[placeholder]:text-muted-foreground/70', className)}
      >
        <span className="truncate"><SelectPrimitive.Value placeholder={placeholder?.label} /></span>
        <SelectPrimitive.Icon><ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 animate-pop max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-overlay"
        >
          <SelectPrimitive.Viewport className="p-1">
            {items.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value === '' ? EMPTY : option.value}
                disabled={option.disabled}
                className="flex h-8 cursor-default select-none items-center justify-between gap-6 rounded-md px-2.5 text-sm outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator><Check className="size-4 text-muted-foreground" aria-hidden /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/**
 * Label, control, hint and error in one unit. The label is always visible and associated with
 * the control; an error replaces the hint and is announced to assistive technology.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  // An error passed in by the page wins; otherwise show what the surrounding form found.
  const found = useFieldError(htmlFor);
  error = error ?? found;
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">
        {label}
        {required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-xs text-danger"><CircleAlert className="size-3.5 shrink-0" aria-hidden />{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
