import { createContext, useContext } from 'react';

/** Validation messages for the form a control sits in, keyed by the control's id. */
export interface FormErrors {
  errors: Record<string, string>;
  clear: (id: string) => void;
}

export const FormErrorsContext = createContext<FormErrors>({ errors: {}, clear: () => {} });

/** The message for one control, if its form has found a problem with it. */
export function useFieldError(id?: string): string | undefined {
  const { errors } = useContext(FormErrorsContext);
  return id ? errors[id] : undefined;
}

type Control = HTMLInputElement | HTMLTextAreaElement;

function labelFor(form: HTMLFormElement, id: string): string {
  // Compared in code, not in a selector, so an id with unusual characters cannot break the lookup.
  const label = Array.from(form.querySelectorAll('label')).find((candidate) => candidate.htmlFor === id);
  return label?.firstChild?.textContent?.trim() ?? '';
}

function requiredMessage(label: string): string {
  if (!label) return 'This field is required.';
  // A screening question reads badly as "<question> is required."
  if (label.endsWith('?') || label.length > 40) return 'An answer is required.';
  return `${label} is required.`;
}

/** Plain-language message for whatever the browser says is wrong with a control. */
function messageFor(control: Control, label: string): string {
  const { validity } = control;
  if (validity.valueMissing) return requiredMessage(label);
  if (validity.typeMismatch && control.type === 'email') return 'Enter a full email address, such as name@company.com.';
  if (validity.typeMismatch && control.type === 'url') return 'Enter a full link, starting with https://';
  if (validity.tooShort) return `Use at least ${control.minLength} characters.`;
  if (validity.tooLong) return `Use at most ${control.maxLength} characters.`;
  if (validity.rangeUnderflow) return `Enter ${control.getAttribute('min')} or more.`;
  if (validity.rangeOverflow) return `Enter ${control.getAttribute('max')} or less.`;
  return 'Check this field.';
}

/**
 * Checks every control in a form using the rules already written on it (required, type,
 * minLength ...) and returns our own wording for each problem, plus the first control to focus.
 */
export function validateForm(form: HTMLFormElement): { errors: Record<string, string>; first?: HTMLElement } {
  const errors: Record<string, string> = {};
  let first: HTMLElement | undefined;
  const note = (element: HTMLElement, message: string) => {
    if (!element.id || errors[element.id]) return;
    errors[element.id] = message;
    first ??= element;
  };

  for (const element of Array.from(form.elements)) {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) continue;
    if (element.disabled || element.type === 'hidden' || element.validity.valid) continue;
    note(element, messageFor(element, labelFor(form, element.id)));
  }
  // Our own dropdown is a button, so the browser does not validate it.
  for (const trigger of Array.from(form.querySelectorAll<HTMLElement>('[data-select][data-required="true"][data-empty="true"]'))) {
    note(trigger, 'Choose an option.');
  }
  return { errors, first };
}
