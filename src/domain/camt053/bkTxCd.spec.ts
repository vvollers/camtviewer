import { describe, expect, it } from 'vitest';
import { resolveBankTransactionCode } from './bkTxCd';

describe('resolveBankTransactionCode', () => {
  it('resolves exact Domain/Family/SubFamily codes', () => {
    const res = resolveBankTransactionCode({
      domain: 'PMNT',
      family: 'RCDT',
      subFamily: 'ESCT',
    });
    expect(res.isoCode).toBe('PMNT/RCDT/ESCT');
    expect(res.label).toBe('SEPA Credit Transfer');
  });

  it('falls back to family, domain, proprietary, and default labels', () => {
    expect(
      resolveBankTransactionCode({ domain: 'PMNT', family: 'RCDT', subFamily: 'ZZZZ' }).label,
    ).toBe('Received Credit Transfer');

    expect(
      resolveBankTransactionCode({ domain: 'FORX', family: 'UNKN', subFamily: 'ZZZZ' }).label,
    ).toBe('Foreign Exchange');

    expect(
      resolveBankTransactionCode({ proprietaryCode: 'NTRF', proprietaryIssuer: 'SWIFT' }).label,
    ).toBe('SWIFT: NTRF');

    expect(resolveBankTransactionCode({ proprietaryCode: 'N123' }).label).toBe('N123');
    expect(resolveBankTransactionCode({}).label).toBe('Other Transaction');
  });
});
