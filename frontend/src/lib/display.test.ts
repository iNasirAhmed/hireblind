import { describe, expect, it } from 'vitest';
import { candidateAlias, formatRelativeDay, sentenceCase, stageKey } from './display';

describe('stageKey', () => {
  it('splits the shortlist into its two tiers', () => {
    expect(stageKey({ pipelineStage: 'SHORTLISTED', shortlistTier: 'PRIMARY' })).toBe('PRIMARY');
    expect(stageKey({ pipelineStage: 'SHORTLISTED', shortlistTier: 'BUFFER' })).toBe('BUFFER');
  });

  it('treats rejected and hired as final, whatever tier is left over', () => {
    expect(stageKey({ pipelineStage: 'REJECTED', shortlistTier: 'PRIMARY' })).toBe('REJECTED');
    expect(stageKey({ pipelineStage: 'HIRED', shortlistTier: 'PRIMARY' })).toBe('HIRED');
  });

  it('counts anything else as still in review', () => {
    expect(stageKey({ pipelineStage: 'SCREENED', shortlistTier: null })).toBe('SCREENED');
    expect(stageKey({ pipelineStage: undefined, shortlistTier: undefined })).toBe('SCREENED');
  });
});

describe('formatRelativeDay', () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

  it('words recent days for scanning', () => {
    expect(formatRelativeDay(daysAgo(0))).toBe('Today');
    expect(formatRelativeDay(daysAgo(1))).toBe('Yesterday');
    expect(formatRelativeDay(daysAgo(3))).toBe('3 days ago');
  });

  it('falls back to a date after a week, and to a dash for nothing', () => {
    expect(formatRelativeDay(daysAgo(30))).toMatch(/\d{4}/);
    expect(formatRelativeDay(null)).toBe('—');
    expect(formatRelativeDay('not a date')).toBe('—');
  });
});

describe('candidateAlias', () => {
  it('uses the stored reference', () => {
    expect(candidateAlias({ id: 'abc', candidateLabel: 'Candidate 7KQ2MX' })).toBe('Candidate 7KQ2MX');
  });

  it('never falls back to a name: it derives a code from the id', () => {
    expect(candidateAlias({ id: '9a85c98c-67e2-4d18-bfb1-9b286d3bc935', candidateLabel: '' })).toBe('Candidate 9A85C9');
  });
});

describe('sentenceCase', () => {
  it('turns API constants into words', () => {
    expect(sentenceCase('SHORTLIST_GENERATED')).toBe('Shortlist generated');
  });
});
