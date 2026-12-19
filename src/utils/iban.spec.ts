import { describe, expect, it } from 'vitest';
import { formatIban, formatIbanShort, normalizeIban } from './iban';

describe('iban utils', () => {
  it('normalizes, formats in 4-char groups, and shortens IBANs', () => {
    expect(normalizeIban(' nl91 abna 0417 1643 00 ')).toBe('NL91ABNA0417164300');
    expect(formatIban('NL91ABNA0417164300')).toBe('NL91 ABNA 0417 1643 00');
    expect(formatIban('')).toBe('');
    expect(formatIbanShort('NL91ABNA0417164300')).toBe('NL91···4300');
    expect(formatIbanShort('SHORT123')).toBe('SHORT123');
  });
});
