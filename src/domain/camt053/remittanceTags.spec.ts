import { describe, expect, it } from 'vitest';
import { parseRemittanceTags } from './remittanceTags';

describe('parseRemittanceTags', () => {
  it('returns dialect none for empty or plain remittance lines', () => {
    expect(parseRemittanceTags([]).dialect).toBe('none');
    expect(parseRemittanceTags(['   ']).dialect).toBe('none');
    expect(parseRemittanceTags(['Invoice 2026-1042 consultancy services']).dialect).toBe('none');
  });

  it('extracts German DK SEPA tags non-destructively and picks SVWZ as cleanSummary', () => {
    const parsed = parseRemittanceTags([
      'EREF+CLOUD-2026-12 MREF+MNDT-99 CRED+DE98ZZZ09999999999',
      'SVWZ+Monthly hosting fee ABWA+Ultimate Payer GmbH',
    ]);
    expect(parsed.dialect).toBe('dk-sepa');
    expect(parsed.cleanSummary).toBe('Monthly hosting fee');
    expect(parsed.tags.map((t) => [t.key, t.value])).toEqual([
      ['EREF', 'CLOUD-2026-12'],
      ['MREF', 'MNDT-99'],
      ['CRED', 'DE98ZZZ09999999999'],
      ['SVWZ', 'Monthly hosting fee'],
      ['ABWA', 'Ultimate Payer GmbH'],
    ]);
  });

  it('falls back to first DK tag when SVWZ is absent and ignores empty tag values', () => {
    const parsed = parseRemittanceTags(['EREF+REF-123 MREF+']);
    expect(parsed.dialect).toBe('dk-sepa');
    expect(parsed.cleanSummary).toBe('REF-123');
    expect(parsed.tags).toHaveLength(1);

    expect(parseRemittanceTags(['EREF+']).dialect).toBe('none');
  });

  it('extracts Dutch ABN AMRO slash-delimited metadata tags', () => {
    const parsed = parseRemittanceTags([
      '/TRTP/SEPA OVERBOEKING/IBAN/NL20INGB0001234567/BIC/INGBNL2A/NAME/Demo Partner BV/REMI/Invoice 2024-99/EREF/INV-2024-99/',
    ]);
    expect(parsed.dialect).toBe('abn-amro');
    expect(parsed.cleanSummary).toBe('Invoice 2024-99');
    expect(parsed.tags.find((t) => t.key === 'IBAN')?.value).toBe('NL20INGB0001234567');
    expect(parsed.tags.find((t) => t.key === 'NAME')?.value).toBe('Demo Partner BV');
  });

  it('handles ABN AMRO without REMI and rejects non-ABN slash strings', () => {
    const noRemi = parseRemittanceTags(['/TRTP/SEPA INCASSO/NAME/Acme Utility']);
    expect(noRemi.dialect).toBe('abn-amro');
    expect(noRemi.cleanSummary).toBe('SEPA INCASSO');

    expect(parseRemittanceTags(['/UNKNOWN/foo/BAR/baz']).dialect).toBe('none');
    expect(parseRemittanceTags(['/TRTP/only-one']).dialect).toBe('none');
    expect(parseRemittanceTags(['/TRTP//NAME/']).dialect).toBe('none');
  });
});
