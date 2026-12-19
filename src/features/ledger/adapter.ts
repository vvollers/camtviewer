import { absMoney, moneyToNumber, type CamtStatement } from '@/domain/camt053';
import { extractIsoMonth, extractIsoYear, formatIsoDate } from '@/utils/date';
import { formatIban } from '@/utils/iban';
import type { BatchChildRow, LedgerRow } from './types';

function parseCalendarDate(isoDate: string): Date | null {
  if (isoDate.length < 10) return null;
  const year = Number.parseInt(isoDate.slice(0, 4), 10);
  const month = Number.parseInt(isoDate.slice(5, 7), 10);
  const day = Number.parseInt(isoDate.slice(8, 10), 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return new Date(year, month - 1, day);
}

/**
 * Maps an immutable `CamtStatement` into flat AG Grid row objects without mutating domain entries.
 */
export function toLedgerRows(statement: CamtStatement): readonly LedgerRow[] {
  return Object.freeze(
    statement.entries.map((entry) => {
      const bookingDate = formatIsoDate(entry.bookingDate);
      const valueDate = formatIsoDate(entry.valueDate);
      const bookingYear = extractIsoYear(bookingDate);
      const bookingMonth = extractIsoMonth(bookingDate);
      const isBatch =
        entry.txDetails.length > 1 ||
        (entry.batch?.numberOfTxs !== undefined && entry.batch.numberOfTxs > 1);
      const batchCount = entry.batch?.numberOfTxs ?? entry.txDetails.length;

      let counterpartyName = '';
      let counterpartySubtitle = '';
      if (isBatch) {
        counterpartyName = entry.additionalInfo ?? entry.batch?.msgId ?? 'Batch Booking';
        counterpartySubtitle = `${batchCount} child transaction${batchCount === 1 ? '' : 's'}`;
      } else if (entry.counterparty?.name) {
        counterpartyName = entry.counterparty.name;
        counterpartySubtitle = entry.counterparty.iban
          ? formatIban(entry.counterparty.iban)
          : (entry.counterparty.otherAccountId ?? '');
      } else if (entry.counterparty?.iban) {
        counterpartyName = formatIban(entry.counterparty.iban);
        counterpartySubtitle = entry.counterparty.bic ?? '';
      } else if (entry.status === 'PDNG') {
        counterpartyName = entry.bkTxCd.label;
        counterpartySubtitle = 'Pending settlement';
      } else {
        counterpartyName = entry.bkTxCd.label;
        counterpartySubtitle = 'No counterparty details';
      }

      const signedNumber = moneyToNumber(entry.amount);
      const absNumber = moneyToNumber(absMoney(entry.amount));
      const direction: 'Credit' | 'Debit' = entry.creditDebit === 'CRDT' ? 'Credit' : 'Debit';

      const fullRemittanceParts = [
        entry.primaryRemittance,
        entry.additionalInfo,
        entry.structuredRef,
        ...entry.txDetails.flatMap((tx) => tx.remittance.unstructured),
      ].filter(Boolean);

      const txDetails: readonly BatchChildRow[] = Object.freeze(
        entry.txDetails.map((tx) => ({
          id: tx.id,
          counterparty: tx.counterparty?.name ?? tx.counterparty?.iban ?? 'Unknown party',
          iban: tx.counterparty?.iban
            ? formatIban(tx.counterparty.iban)
            : (tx.counterparty?.otherAccountId ?? ''),
          endToEndId: tx.references.endToEndId ?? tx.references.endToEndIdRaw ?? '',
          remittance:
            tx.remittance.parsedTags.cleanSummary ??
            (tx.remittance.unstructured.join(' · ') ||
              tx.remittance.structuredRef ||
              tx.additionalTxInfo ||
              ''),
          amount: tx.amount ?? entry.amount,
          signedNumber: moneyToNumber(tx.amount ?? entry.amount),
        })),
      );

      return Object.freeze({
        id: entry.id,
        fingerprint: entry.fingerprint,
        entry,
        bookingDate,
        bookingDateObj: parseCalendarDate(bookingDate),
        bookingYear,
        bookingMonth,
        valueDate,
        counterpartyName,
        counterpartySubtitle,
        counterpartyIban: entry.counterparty?.iban ?? '',
        counterpartyBic: entry.counterparty?.bic ?? '',
        primaryRemittance: entry.primaryRemittance,
        structuredRef: entry.structuredRef ?? '',
        fullRemittance: Array.from(new Set(fullRemittanceParts)).join(' | '),
        categoryLabel: entry.bkTxCd.label,
        bkTxCdIso: entry.bkTxCd.isoCode ?? '',
        bkTxCdRaw: entry.bkTxCd.isoCode ?? entry.bkTxCd.proprietaryCode ?? '',
        status: entry.status,
        isReversal: entry.isReversal,
        isBatch,
        batchCount,
        direction,
        amount: entry.amount,
        currency: entry.amount.currency,
        signedNumber,
        creditNumber: direction === 'Credit' ? absNumber : 0,
        debitNumber: direction === 'Debit' ? absNumber : 0,
        entryRef: entry.entryRef ?? '',
        acctSvcrRef: entry.acctSvcrRef ?? '',
        endToEndId: entry.endToEndId ?? '',
        uetr: entry.uetr ?? '',
        mandateId: entry.mandateId ?? '',
        txDetails,
      });
    }),
  );
}
