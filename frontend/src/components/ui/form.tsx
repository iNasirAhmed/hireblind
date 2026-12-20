import { useCallback, useMemo, useState, type ComponentProps } from 'react';
import { FormErrorsContext, validateForm } from '@/lib/formErrors';

/**
 * A form that reports problems in the page's own voice. The browser's validation bubbles are
 * switched off; on submit each control is checked against the rules written on it, the message
 * appears under the field, and the first field with a problem takes focus.
 */
export function Form({ onSubmit, children, ...props }: ComponentProps<'form'>) {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const clear = useCallback((id: string) => {
    setErrors((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const submit: NonNullable<ComponentProps<'form'>['onSubmit']> = (event) => {
    const found = validateForm(event.currentTarget);
    setErrors(found.errors);
    if (found.first) {
      event.preventDefault();
      found.first.focus();
      return;
    }
    onSubmit?.(event);
  };

  const context = useMemo(() => ({ errors, clear }), [errors, clear]);

  return (
    <FormErrorsContext.Provider value={context}>
      {/* A message goes away as soon as its field is edited. */}
      <form noValidate onSubmit={submit} onInput={(event) => clear((event.target as HTMLElement).id)} {...props}>
        {children}
      </form>
    </FormErrorsContext.Provider>
  );
}
