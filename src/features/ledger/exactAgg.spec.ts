import type { IAggFuncParams } from 'ag-grid-enterprise';
import { describe, expect, it } from 'vitest';
import { formatMoneyEu, parseMoney } from '@/domain/camt053';
import { createExactAggResult, exactSumAggFunc, isExactAggResult } from './exactAgg';
import type { LedgerRow } from './types';

function mockLeafNode(amountRaw: string, dir: 'CRDT' | 'DBIT') {
  const amount = parseMoney(amountRaw, 'EUR', dir === 'DBIT' ? -1 : 1);
  return {
    group: false,
    data: {
      amount,
      currency: 'EUR',
      direction: dir === 'CRDT' ? 'Credit' : 'Debit',
    } as LedgerRow,
  };
}

describe('exactSumAggFunc', () => {
  it('sums leaf MoneyAmounts using exact bigint math without IEEE-754 drift', () => {
    const params = {
      values: [0.1, 0.2, -0.3],
      column: { getColId: () => 'signedNumber' },
      context: { currency: 'EUR' },
      rowNode: {
        childrenAfterFilter: [
          mockLeafNode('0.10', 'CRDT'),
          mockLeafNode('0.20', 'CRDT'),
          mockLeafNode('0.30', 'DBIT'),
        ],
      },
    } as unknown as IAggFuncParams<LedgerRow>;

    const result = exactSumAggFunc(params);
    expect(isExactAggResult(result)).toBe(true);
    expect(result.money.minorUnits).toBe(0n);
    expect(formatMoneyEu(result.money)).toBe('0,00 EUR');
    expect(result.valueOf()).toBe(0);
  });

  it('aggregates nested group ExactAggResults cleanly', () => {
    const g1 = createExactAggResult(parseMoney('12450.50', 'EUR', 1));
    const g2 = createExactAggResult(parseMoney('1200.00', 'EUR', 1));
    const g3 = createExactAggResult(parseMoney('9947.75', 'EUR', -1));

    const params = {
      values: [g1, g2, g3],
      column: { getColId: () => 'signedNumber' },
      context: { currency: 'EUR' },
      rowNode: {
        childrenAfterFilter: [
          { group: true, aggData: { signedNumber: g1 } },
          { group: true, aggData: { signedNumber: g2 } },
          { group: true, aggData: { signedNumber: g3 } },
        ],
      },
    } as unknown as IAggFuncParams<LedgerRow>;

    const result = exactSumAggFunc(params);
    expect(result.toString()).toBe('+3.702,75');
    expect(result.money.minorUnits).toBe(370275n);
  });
});
