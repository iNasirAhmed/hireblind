import { useState } from 'react';
import { digitsOnly } from '@/lib/signIn';
import { cn } from '@/lib/utils';

const LENGTH = 6;

/**
 * Entry for a 6-digit code. It looks like six boxes and is one text field underneath, so the
 * things people expect of a field all work: pasting the code (with or without the space an
 * email client adds), the phone's "from Messages/Mail" suggestion, backspace, and a screen
 * reader that announces a single labelled field.
 *
 * @param onComplete called once all six digits are in, with the digits
 */
export function CodeInput({
  id,
  value,
  onChange,
  onComplete,
  disabled = false,
  invalid = false,
  autoFocus = false,
}: {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  onComplete?: (digits: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, LENGTH - 1);

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-invalid={invalid || undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // The caret is not drawn, so it is kept at the end where the next box is.
        onSelect={(event) => event.currentTarget.setSelectionRange(value.length, value.length)}
        onChange={(event) => {
          const digits = digitsOnly(event.target.value, LENGTH);
          onChange(digits);
          if (digits.length === LENGTH && digits !== value) onComplete?.(digits);
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0 disabled:cursor-not-allowed"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: LENGTH }, (_, index) => {
          const digit = value[index];
          const current = focused && index === active;
          return (
            <span
              key={index}
              className={cn(
                'tabular flex h-14 items-center justify-center rounded-lg border bg-card font-serif text-3xl transition-colors',
                invalid ? 'border-danger' : current ? 'border-brand ring-2 ring-brand/20' : digit ? 'border-foreground/30' : 'border-input',
                disabled && 'bg-muted opacity-70',
              )}
            >
              {digit ?? (current && <span className="h-7 w-px animate-pulse bg-foreground" />)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
