import type { CamtEntry, MoneyAmount } from '@/domain/camt053';
import type { TagDefinition } from '@/utils/tagStorage';

export interface BatchChildRow {
  readonly id: string;
  readonly counterparty: string;
  readonly iban: string;
  readonly endToEndId: string;
  readonly remittance: string;
  readonly amount: MoneyAmount;
  readonly signedNumber: number;
}

export interface LedgerRow {
  readonly id: string;
  readonly fingerprint: string;
  readonly entry: CamtEntry;
  readonly bookingDate: string;
  readonly bookingDateObj: Date | null;
  readonly bookingYear: string;
  readonly bookingMonth: string;
  readonly valueDate: string;
  readonly counterpartyName: string;
  readonly counterpartySubtitle: string;
  readonly counterpartyIban: string;
  readonly counterpartyBic: string;
  readonly primaryRemittance: string;
  readonly structuredRef: string;
  readonly fullRemittance: string;
  readonly categoryLabel: string;
  readonly bkTxCdIso: string;
  readonly bkTxCdRaw: string;
  readonly status: string;
  readonly isReversal: boolean;
  readonly isBatch: boolean;
  readonly batchCount: number;
  readonly direction: 'Credit' | 'Debit';
  readonly amount: MoneyAmount;
  readonly currency: string;
  /** Numeric value ONLY for AG Grid number filters and Integrated Charts — never summed for totals. */
  readonly signedNumber: number;
  readonly creditNumber: number;
  readonly debitNumber: number;
  readonly entryRef: string;
  readonly acctSvcrRef: string;
  readonly endToEndId: string;
  readonly uetr: string;
  readonly mandateId: string;
  readonly txDetails: readonly BatchChildRow[];
}

export interface LedgerGridContext {
  currency: string;
  bookedCount: number;
  pendingCount: number;
  totalCount: number;
  getEntryTags: (fingerprint: string) => readonly TagDefinition[];
  getEntryTagNames: (fingerprint: string) => string[];
  openRowTagEditor: (entryId: string, fingerprint: string) => void;
  openRowPdf: (entryId: string) => void;
}

export type QuickFilterPill =
  'all' | 'credits' | 'debits' | 'batches' | 'reversals' | 'pending' | 'pdf';

export type GroupPresetId =
  'flat' | 'month' | 'year-month' | 'counterparty' | 'category' | 'tags' | 'direction';

export type ChartPresetId =
  'monthly-cashflow' | 'daily-net' | 'category-breakdown' | 'top-counterparties';
