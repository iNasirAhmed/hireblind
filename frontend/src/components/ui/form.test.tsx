import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { Form } from './form';
import { Field, Input } from './input';

describe('Form', () => {
  it('shows its own message under an empty required field and does not submit', () => {
    const onSubmit = vi.fn();
    const { container, getByRole } = render(
      <Form onSubmit={onSubmit}>
        <Field label="Work email" htmlFor="email" required>
          <Input id="email" type="email" required />
        </Field>
        <button type="submit">Send</button>
      </Form>,
    );

    fireEvent.submit(container.querySelector('form')!);

    expect(onSubmit).not.toHaveBeenCalled();
    expect(getByRole('alert').textContent).toBe('Work email is required.');
    expect(container.querySelector('#email')?.getAttribute('aria-invalid')).toBe('true');
    // The browser's own validation bubbles are switched off.
    expect(container.querySelector('form')?.noValidate).toBe(true);
  });

  it('clears the message once the field is edited, and submits when valid', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const { container, queryByRole } = render(
      <Form onSubmit={onSubmit}>
        <Field label="Name" htmlFor="name" required>
          <Input id="name" required />
        </Field>
      </Form>,
    );
    const formElement = container.querySelector('form')!;
    const input = container.querySelector('#name') as HTMLInputElement;

    fireEvent.submit(formElement);
    expect(queryByRole('alert')).not.toBeNull();

    fireEvent.input(input, { target: { value: 'Maya' } });
    expect(queryByRole('alert')).toBeNull();

    fireEvent.submit(formElement);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
