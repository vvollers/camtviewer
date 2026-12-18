import type { GridApi, IAggFuncParams } from 'ag-grid-enterprise';
import {
  absMoney,
  addMoney,
  formatMoneyEu,
  moneyToNumber,
  zeroMoney,
  type MoneyAmount,
} from '@/domain/camt053';
import type { LedgerGridContext, LedgerRow } from './types';

export interface ExactAggResult {
  readonly __exactAgg: true;
  readonly money: MoneyAmount;
  readonly numericValue: number;
  valueOf(): number;
  toString(): string;
}

export function isExactAggResult(val: unknown): val is ExactAggResult {
  return (
    typeof val === 'object' &&
    val !== null &&
    '__exactAgg' in val &&
    (val as ExactAggResult).__exactAgg === true
  );
}

export function createExactAggResult(money: MoneyAmount): ExactAggResult {
  const numericValue = moneyToNumber(money);
  return Object.freeze({
    __exactAgg: true as const,
    money,
    numericValue,
    valueOf() {
      return numericValue;
    },
    toString() {
      return formatMoneyEu(money, { showSign: 'always', showCurrency: false });
    },
  });
}

function moneyForRowColumn(row: LedgerRow, colId: string): MoneyAmount | null {
  if (colId === 'signedNumber') {
    return row.amount;
  }
  if (colId === 'creditNumber') {
    return row.direction === 'Credit' ? absMoney(row.amount) : zeroMoney(row.currency);
  }
  if (colId === 'debitNumber') {
    return row.direction === 'Debit' ? absMoney(row.amount) : zeroMoney(row.currency);
  }
  return null;
}

/**
 * Custom AG Grid Enterprise aggregation function (`aggFunc: 'exactSum'`) using
 * exact `bigint` arithmetic so grouped totals and grand totals never suffer IEEE-754 drift.
 */
export function exactSumAggFunc(params: IAggFuncParams<LedgerRow>): ExactAggResult {
  const ctx = params.context as LedgerGridContext | undefined;
  const fallbackCurrency = ctx?.currency ?? 'EUR';
  const colId = params.column.getColId();

  let acc: MoneyAmount | null = null;

  // Prefer traversing AG Grid's filtered children so we always sum exact MoneyAmount objects
  const children = params.rowNode?.childrenAfterFilter;
  if (children && children.length > 0) {
    for (const child of children) {
      let itemMoney: MoneyAmount | null = null;
      if (child.group) {
        const aggVal = child.aggData?.[colId];
        if (isExactAggResult(aggVal)) {
          itemMoney = aggVal.money;
        }
      } else if (child.data) {
        itemMoney = moneyForRowColumn(child.data, colId);
      }

      if (itemMoney) {
        if (!acc) {
          acc = itemMoney;
        } else if (acc.currency === itemMoney.currency) {
          acc = addMoney(acc, itemMoney);
        }
      }
    }

    return createExactAggResult(acc ?? zeroMoney(fallbackCurrency));
  }

  // Direct values fallback (e.g. unit testing or pivot values)
  for (const val of params.values) {
    if (isExactAggResult(val)) {
      acc =
        acc && acc.currency === val.money.currency ? addMoney(acc, val.money) : (acc ?? val.money);
    }
  }

  return createExactAggResult(acc ?? zeroMoney(fallbackCurrency));
}

export interface RangeExactSummary {
  readonly cellCount: number;
  readonly monetaryCount: number;
  readonly sum: MoneyAmount | null;
  readonly mixedCurrencies: boolean;
}

/**
 * Computes an exact `bigint` sum over selected AG Grid cell ranges without floating-point drift.
 */
export function sumSelectedRangesExact(api: GridApi<LedgerRow>): RangeExactSummary {
  const ranges = api.getCellRanges();
  if (!ranges || ranges.length === 0) {
    return { cellCount: 0, monetaryCount: 0, sum: null, mixedCurrencies: false };
  }

  const visitedCells = new Set<string>();
  let monetaryCount = 0;
  let sum: MoneyAmount | null = null;
  let mixedCurrencies = false;

  for (const range of ranges) {
    if (!range.startRow || !range.endRow) continue;
    const startIdx = Math.min(range.startRow.rowIndex, range.endRow.rowIndex);
    const endIdx = Math.max(range.startRow.rowIndex, range.endRow.rowIndex);

    for (let rowIndex = startIdx; rowIndex <= endIdx; rowIndex += 1) {
      const node = api.getDisplayedRowAtIndex(rowIndex);
      if (!node || node.rowPinned) continue;

      for (const col of range.columns) {
        const colId = col.getColId();
        const key = `${rowIndex}:${colId}`;
        if (visitedCells.has(key)) continue;
        visitedCells.add(key);

        let cellMoney: MoneyAmount | null = null;
        if (node.group) {
          const aggVal = node.aggData?.[colId];
          if (isExactAggResult(aggVal)) {
            cellMoney = aggVal.money;
          }
        } else if (node.data) {
          cellMoney = moneyForRowColumn(node.data, colId);
        }

        if (cellMoney) {
          monetaryCount += 1;
          if (!sum) {
            sum = cellMoney;
          } else if (sum.currency === cellMoney.currency) {
            sum = addMoney(sum, cellMoney);
          } else {
            mixedCurrencies = true;
          }
        }
      }
    }
  }

  return {
    cellCount: visitedCells.size,
    monetaryCount,
    sum: mixedCurrencies ? null : sum,
    mixedCurrencies,
  };
}
