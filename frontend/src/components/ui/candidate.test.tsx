import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Reference, Score, StageBadge } from './candidate';

describe('Reference', () => {
  it('keeps the shared word quiet and gives the code the weight', () => {
    const { container } = render(<Reference submission={{ id: 'x', candidateLabel: 'Candidate 9A85C9' }} />);
    const [word, code] = container.querySelectorAll('span > span');
    expect(word.textContent?.trim()).toBe('Candidate');
    expect(code.textContent).toBe('9A85C9');
    expect(code.className).toContain('font-medium');
  });
});

describe('Score', () => {
  it('says so when there is no score, instead of showing zero', () => {
    const { container } = render(<Score value={null} />);
    expect(container.textContent).toBe('Not scored');
  });

  it('rounds the score and keeps the bar inside its track', () => {
    const { container } = render(<Score value={104.6} />);
    expect(container.textContent).toBe('105');
    expect((container.querySelector('span span span') as HTMLElement).style.width).toBe('100%');
  });
});

describe('StageBadge', () => {
  it('labels each stage in the words the team uses', () => {
    expect(render(<StageBadge submission={{ pipelineStage: 'SHORTLISTED', shortlistTier: 'BUFFER' }} />).container.textContent).toBe('Backup');
    expect(render(<StageBadge submission={{ pipelineStage: 'HIRED', shortlistTier: 'PRIMARY' }} />).container.textContent).toBe('Hired');
  });
});
