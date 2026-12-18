import { describe, expect, it } from 'vitest';
import { extractIsoMonth, extractIsoYear, formatDateRange, formatIsoDate } from './date';

describe('date utils', () => {
  it('extracts ISO YYYY-MM-DD, YYYY-MM, and YYYY without timezone shifts', () => {
    expect(formatIsoDate('2026-12-01T00:00:00+01:00')).toBe('2026-12-01');
    expect(formatIsoDate('2026-12-01')).toBe('2026-12-01');
    expect(formatIsoDate('')).toBe('');
    expect(formatIsoDate('custom')).toBe('custom');
    expect(extractIsoMonth('2026-12-01')).toBe('2026-12');
    expect(extractIsoYear('2026-12-01')).toBe('2026');
    expect(extractIsoMonth('')).toBe('');
    expect(extractIsoYear('')).toBe('');
  });

  it('formats date ranges cleanly', () => {
    expect(formatDateRange('2026-12-01', '2026-12-03')).toBe('2026-12-01 – 2026-12-03');
    expect(formatDateRange('2026-12-01', '2026-12-01')).toBe('2026-12-01');
    expect(formatDateRange('2026-12-01')).toBe('2026-12-01');
    expect(formatDateRange(undefined, undefined)).toBe('');
  });
});
