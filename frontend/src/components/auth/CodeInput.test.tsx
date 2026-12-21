import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { CodeInput } from './CodeInput';

function Harness({ onComplete }: { onComplete: (digits: string) => void }) {
  const [value, setValue] = useState('');
  return <CodeInput id="code" value={value} onChange={setValue} onComplete={onComplete} />;
}

describe('CodeInput', () => {
  it('is one field that a phone can fill from the message it just received', () => {
    const { container } = render(<Harness onComplete={() => {}} />);
    const fields = container.querySelectorAll('input');

    expect(fields).toHaveLength(1);
    expect(fields[0].getAttribute('autocomplete')).toBe('one-time-code');
    expect(fields[0].getAttribute('inputmode')).toBe('numeric');
  });

  it('accepts a pasted code with a space in it, and reports it once it is whole', () => {
    const onComplete = vi.fn();
    const { container } = render(<Harness onComplete={onComplete} />);
    const field = container.querySelector('input')!;

    fireEvent.change(field, { target: { value: '12' } });
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: '123 456' } });
    expect(field.value).toBe('123456');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('ignores letters and anything past six digits', () => {
    const { container } = render(<Harness onComplete={() => {}} />);
    const field = container.querySelector('input')!;

    fireEvent.change(field, { target: { value: 'ab12cd3456789' } });
    expect(field.value).toBe('123456');
  });
});
