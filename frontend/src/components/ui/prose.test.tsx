import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Prose } from './prose';

describe('Prose', () => {
  it('turns dashed lines into a list under their heading', () => {
    const { container } = render(<Prose text={'Build our services.\n\nRequirements\n- Java\n- PostgreSQL'} />);
    expect(container.querySelector('h4')?.textContent).toBe('Requirements');
    expect([...container.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['Java', 'PostgreSQL']);
    expect(container.querySelector('p')?.textContent).toBe('Build our services.');
  });

  it('shows markup as text instead of interpreting it', () => {
    const { container } = render(<Prose text={'<img src=x onerror=alert(1)> hello'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)> hello');
  });

  it('keeps a sentence as a paragraph even when it is short', () => {
    const { container } = render(<Prose text={'We are hiring.\n\nJoin us.'} />);
    expect(container.querySelectorAll('h4')).toHaveLength(0);
    expect(container.querySelectorAll('p')).toHaveLength(2);
  });
});
