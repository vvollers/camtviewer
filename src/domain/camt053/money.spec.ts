import { describe, expect, it } from 'vitest';
import {
  absMoney,
  addMoney,
  compareMoney,
  CurrencyMismatchError,
  formatMoneyEu,
  getCurrencyDecimals,
  isZeroMoney,
  moneyToCanonicalDecimal,
  moneyToNumber,
  negateMoney,
  parseMoney,
  subtractMoney,
  sumMoney,
  zeroMoney,
} from './money';

describe('money (exact bigint arithmetic & EU formatting)', () => {
  it('determines ISO 4217 decimal places for 0-, 2-, and 3-decimal currencies', () => {
    expect(getCurrencyDecimals('EUR')).toBe(2);
    expect(getCurrencyDecimals('jpy')).toBe(0);
    expect(getCurrencyDecimals('KWD')).toBe(3);
  });

  it('avoids IEEE-754 drift (0.10 + 0.20 === 0.30 exactly)', () => {
    const a = parseMoney('0.10', 'EUR');
    const b = parseMoney('0.20', 'EUR');
    const sum = addMoney(a, b);
    expect(sum.minorUnits).toBe(30n);
    expect(formatMoneyEu(sum)).toBe('0,30 EUR');
    expect(compareMoney(sum, parseMoney('0.30', 'EUR'))).toBe(0);
  });

  it('supports up to 5 fractional digits and preserves non-zero precision on format', () => {
    const a = parseMoney('1234.56789', 'EUR');
    const b = parseMoney('0.00011', 'EUR');
    const sum = addMoney(a, b);
    expect(sum.scale).toBe(5);
    expect(formatMoneyEu(sum)).toBe('1.234,568 EUR');

    const exactCents = addMoney(parseMoney('12.34500', 'EUR'), parseMoney('0.00500', 'EUR'));
    expect(formatMoneyEu(exactCents)).toBe('12,35 EUR');
  });

  it('handles zero-decimal currencies and rescaling between different scales', () => {
    const jpy = parseMoney('125000', 'JPY');
    expect(formatMoneyEu(jpy)).toBe('125.000 JPY');
    expect(moneyToCanonicalDecimal(jpy.minorUnits, jpy.scale)).toBe('125000');

    const mixed = addMoney(parseMoney('10', 'EUR'), parseMoney('0.125', 'EUR'));
    expect(formatMoneyEu(mixed)).toBe('10,125 EUR');
    expect(formatMoneyEu(subtractMoney(mixed, parseMoney('10.125', 'EUR')))).toBe('0,00 EUR');
  });

  it('applies signs, negation, abs, comparison, and typographic vs ascii minus', () => {
    const debit = parseMoney('9947.75', 'EUR', -1);
    const credit = parseMoney('13650.50', 'EUR', 1);
    const explicitNeg = parseMoney('-42.50', 'EUR');

    expect(debit.minorUnits).toBe(-994775n);
    expect(formatMoneyEu(debit, { showSign: 'always' })).toBe('\u22129.947,75 EUR');
    expect(formatMoneyEu(debit, { showSign: 'always', minusSign: 'ascii' })).toBe('-9.947,75 EUR');
    expect(formatMoneyEu(credit, { showSign: 'always', showCurrency: false })).toBe('+13.650,50');
    expect(formatMoneyEu(debit, { showSign: 'never', showCurrency: false })).toBe('9.947,75');
    expect(formatMoneyEu(zeroMoney('EUR'), { showSign: 'always' })).toBe('0,00 EUR');

    expect(absMoney(debit).minorUnits).toBe(994775n);
    expect(absMoney(credit)).toBe(credit);
    expect(negateMoney(credit).minorUnits).toBe(-1365050n);
    expect(negateMoney(zeroMoney('EUR')).minorUnits).toBe(0n);
    expect(compareMoney(debit, credit)).toBe(-1);
    expect(compareMoney(credit, debit)).toBe(1);
    expect(isZeroMoney(zeroMoney('EUR'))).toBe(true);
    expect(isZeroMoney(explicitNeg)).toBe(false);
    expect(moneyToNumber(debit)).toBe(-9947.75);
  });

  it('sums arrays accurately and throws on currency mismatch or invalid decimal strings', () => {
    const total = sumMoney(
      [parseMoney('100.00', 'EUR'), parseMoney('25.50', 'EUR', -1), parseMoney('0.50', 'EUR')],
      'EUR',
    );
    expect(formatMoneyEu(total)).toBe('75,00 EUR');

    expect(() => addMoney(parseMoney('10.00', 'EUR'), parseMoney('10.00', 'USD'))).toThrow(
      CurrencyMismatchError,
    );
    expect(() => parseMoney('not-a-number', 'EUR')).toThrow(/Invalid monetary amount/);
    expect(parseMoney('0.00', '', -1).currency).toBe('XXX');
    expect(zeroMoney('').currency).toBe('XXX');
  });
});
