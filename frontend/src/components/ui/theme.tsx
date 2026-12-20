import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

/** Three-way appearance switch: light, dark, or follow the operating system. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn('inline-flex rounded-full bg-muted p-0.5', className)}>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={theme === option.value}
          aria-label={option.label}
          title={option.label}
          onClick={() => setTheme(option.value)}
          className={cn(
            'flex size-7 items-center justify-center rounded-full transition-colors',
            theme === option.value ? 'bg-card text-foreground shadow-[0_1px_2px_hsl(0_0%_0%/0.12)]' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <option.icon className="size-3.5" aria-hidden />
        </button>
      ))}
    </div>
  );
}
