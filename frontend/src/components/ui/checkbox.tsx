import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A checkbox drawn in the product's own style. Works inside a <label>, or alone with `label`. */
export function Checkbox({
  checked,
  onChange,
  disabled,
  label,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Accessible name, for a checkbox with no visible label of its own. */
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        checked ? 'border-foreground bg-foreground text-background' : 'border-input bg-card hover:border-foreground/40',
        className,
      )}
    >
      {checked && <Check className="size-3" strokeWidth={3} aria-hidden />}
    </button>
  );
}
