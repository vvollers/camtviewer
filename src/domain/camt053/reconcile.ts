import {
  absMoney,
  addMoney,
  compareMoney,
  formatMoneyEu,
  isZeroMoney,
  subtractMoney,
  zeroMoney,
} from './money';
import type {
  CamtBalance,
  CamtEntry,
  CamtTransactionsSummary,
  ReconciliationResult,
  ReconciliationStatus,
} from './types';

function findOpeningBalance(balances: readonly CamtBalance[]): CamtBalance | undefined {
  return (
    balances.find((b) => b.code === 'OPBD') ??
    balances.find((b) => b.code === 'PRCD') ??
    balances.find((b) => b.code === 'ITBD')
  );
}

function findClosingBalance(
  balances: readonly CamtBalance[],
  opening?: CamtBalance,
): CamtBalance | undefined {
  const clbd = balances.find((b) => b.code === 'CLBD');
  if (clbd) {
    return clbd;
  }
  for (let i = balances.length - 1; i >= 0; i -= 1) {
    const candidate = balances[i]!;
    if (candidate.code === 'ITBD' && candidate !== opening) {
      return candidate;
    }
  }
  return undefined;
}

function findAvailableBalance(balances: readonly CamtBalance[]): CamtBalance | undefined {
  return balances.find((b) => b.code === 'CLAV') ?? balances.find((b) => b.code === 'ITAV');
}

/**
 * Reconciles booked entries (`BOOK`) against opening (`OPBD` -> `PRCD` -> `ITBD`)
 * and closing (`CLBD`) balances using exact bigint arithmetic.
 * Non-booked entries (`PDNG`, `INFO`) are counted separately and excluded from booked math.
 */
export function reconcileStatement(
  balances: readonly CamtBalance[],
  entries: readonly CamtEntry[],
  currency: string,
  summary?: CamtTransactionsSummary,
): ReconciliationResult {
  const openingBalance = findOpeningBalance(balances);
  const closingBalance = findClosingBalance(balances, openingBalance);
  const availableBalance = findAvailableBalance(balances);

  let bookedCreditTotal = zeroMoney(currency);
  let bookedDebitTotal = zeroMoney(currency);
  let bookedNetTotal = zeroMoney(currency);
  let bookedCreditCount = 0;
  let bookedDebitCount = 0;
  let bookedCount = 0;
  let pendingCount = 0;
  let infoCount = 0;
  const summaryMismatches: string[] = [];

  for (const entry of entries) {
    if (entry.status === 'BOOK') {
      bookedCount += 1;
      if (entry.amount.currency !== currency) {
        summaryMismatches.push(
          `Entry #${entry.index + 1} currency (${entry.amount.currency}) differs from statement currency (${currency}).`,
        );
        continue;
      }
      if (entry.creditDebit === 'CRDT') {
        bookedCreditCount += 1;
        bookedCreditTotal = addMoney(bookedCreditTotal, absMoney(entry.amount));
      } else {
        bookedDebitCount += 1;
        bookedDebitTotal = addMoney(bookedDebitTotal, absMoney(entry.amount));
      }
      bookedNetTotal = addMoney(bookedNetTotal, entry.amount);
    } else if (entry.status === 'PDNG') {
      pendingCount += 1;
    } else if (entry.status === 'INFO') {
      infoCount += 1;
    }
  }

  let status: ReconciliationStatus = 'incomplete';
  let expectedClosing = undefined;
  let delta = undefined;

  if (
    openingBalance &&
    closingBalance &&
    openingBalance.amount.currency === currency &&
    closingBalance.amount.currency === currency
  ) {
    expectedClosing = addMoney(openingBalance.amount, bookedNetTotal);
    delta = subtractMoney(closingBalance.amount, expectedClosing);
    status = isZeroMoney(delta) ? 'matched' : 'mismatch';
  }

  if (summary) {
    if (summary.totalEntriesCount !== undefined && summary.totalEntriesCount !== entries.length) {
      summaryMismatches.push(
        `TxsSummry total count (${summary.totalEntriesCount}) differs from parsed entries (${entries.length}).`,
      );
    }
    if (
      summary.totalCreditCount !== undefined &&
      summary.totalCreditCount !== bookedCreditCount &&
      pendingCount === 0 &&
      infoCount === 0
    ) {
      summaryMismatches.push(
        `TxsSummry credit count (${summary.totalCreditCount}) differs from parsed credits (${bookedCreditCount}).`,
      );
    }
    if (
      summary.totalDebitCount !== undefined &&
      summary.totalDebitCount !== bookedDebitCount &&
      pendingCount === 0 &&
      infoCount === 0
    ) {
      summaryMismatches.push(
        `TxsSummry debit count (${summary.totalDebitCount}) differs from parsed debits (${bookedDebitCount}).`,
      );
    }
    if (
      summary.totalNetEntryAmount &&
      summary.totalNetEntryAmount.currency === currency &&
      compareMoney(summary.totalNetEntryAmount, bookedNetTotal) !== 0
    ) {
      summaryMismatches.push(
        `TxsSummry net amount (${formatMoneyEu(summary.totalNetEntryAmount)}) differs from booked net (${formatMoneyEu(bookedNetTotal)}).`,
      );
    }
  }

  return Object.freeze({
    status,
    currency,
    openingBalance,
    closingBalance,
    availableBalance,
    bookedCreditTotal,
    bookedDebitTotal,
    bookedNetTotal,
    bookedCreditCount,
    bookedDebitCount,
    bookedCount,
    pendingCount,
    infoCount,
    expectedClosing,
    delta,
    summaryMismatches: Object.freeze(summaryMismatches),
  });
}
