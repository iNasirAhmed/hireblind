import { describe, expect, it } from 'vitest';
import { digitsOnly, providerErrorMessage } from './signIn';

describe('digitsOnly', () => {
  it('keeps the digits of a pasted code, whatever came with them', () => {
    expect(digitsOnly('123456')).toBe('123456');
    expect(digitsOnly('123 456')).toBe('123456');
    expect(digitsOnly(' Your code is: 048-213. ')).toBe('048213');
  });

  it('never returns more than the code is long', () => {
    expect(digitsOnly('1234567890')).toBe('123456');
    expect(digitsOnly('abc')).toBe('');
  });
});

describe('providerErrorMessage', () => {
  it('words each reason the server gives', () => {
    expect(providerErrorMessage('cancelled')).toMatch(/cancelled/i);
    expect(providerErrorMessage('unverified')).toMatch(/not been verified/i);
  });

  it('never shows a reason it does not know, such as text put in the address by someone else', () => {
    const fallback = providerErrorMessage('failed');
    expect(providerErrorMessage('<script>alert(1)</script>')).toBe(fallback);
    expect(providerErrorMessage(null)).toBe(fallback);
  });
});
