import { describe, expect, it } from 'vitest';
import { formatIban, formatIbanShort, normalizeIban, redactIban } from './iban';

describe('iban utils', () => {
  it('normalizes, formats in 4-char groups, shortens, and redacts IBANs', () => {
    expect(normalizeIban(' nl91 abna 0417 1643 00 ')).toBe('NL91ABNA0417164300');
    expect(formatIban('NL91ABNA0417164300')).toBe('NL91 ABNA 0417 1643 00');
    expect(formatIban('')).toBe('');
    expect(formatIbanShort('NL91ABNA0417164300')).toBe('NL91···4300');
    expect(formatIbanShort('SHORT123')).toBe('SHORT123');
    expect(redactIban('NL91ABNA0417164300')).toBe('NL91 •••• •••• ••43 00');
    expect(redactIban('SHORT')).toBe('•••• ••••');
  });
});
