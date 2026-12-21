import { describe, expect, it } from 'vitest';
import { csvCell } from './csv';

describe('csvCell', () => {
  it('leaves plain values alone', () => {
    expect(csvCell('Backend Engineer')).toBe('Backend Engineer');
    expect(csvCell(86)).toBe('86');
    expect(csvCell(null)).toBe('');
  });

  it('quotes values that contain commas, quotes or line breaks', () => {
    expect(csvCell('Engineer, Backend')).toBe('"Engineer, Backend"');
    expect(csvCell('The "best" role')).toBe('"The ""best"" role"');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('stops a value from running as a spreadsheet formula', () => {
    expect(csvCell('=HYPERLINK("http://evil.example")')).toBe(`"'=HYPERLINK(""http://evil.example"")"`);
    expect(csvCell('+1 555 0100')).toBe("'+1 555 0100");
    expect(csvCell('@handle')).toBe("'@handle");
  });
});
