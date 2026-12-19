import type { MoneyAmount } from './money';

export type CreditDebitIndicator = 'CRDT' | 'DBIT';
export type EntryStatus = 'BOOK' | 'PDNG' | 'INFO' | (string & {});
export type BalanceCode =
  'OPBD' | 'PRCD' | 'CLBD' | 'CLAV' | 'ITBD' | 'ITAV' | 'FWAV' | (string & {});
export type ReconciliationStatus = 'matched' | 'mismatch' | 'incomplete';

export interface ParseWarning {
  readonly code: string;
  readonly message: string;
  readonly path?: string;
}

export interface CamtPagination {
  readonly pageNumber: string;
  readonly lastPage: boolean;
}

export interface CamtGroupHeader {
  readonly msgId: string;
  readonly createdAt?: string;
  readonly pagination?: CamtPagination;
  readonly additionalInfo?: string;
}

export interface CamtAccount {
  readonly iban?: string;
  readonly otherId?: string;
  readonly currency?: string;
  readonly name?: string;
  readonly ownerName?: string;
  readonly bic?: string;
}

export interface CamtBalance {
  readonly code: BalanceCode;
  readonly amount: MoneyAmount;
  readonly creditDebit: CreditDebitIndicator;
  readonly date?: string;
}

export interface CamtBankTransactionCode {
  readonly domain?: string;
  readonly family?: string;
  readonly subFamily?: string;
  readonly proprietaryCode?: string;
  readonly proprietaryIssuer?: string;
  readonly isoCode?: string;
  readonly label: string;
}

export interface CamtParty {
  readonly name?: string;
  readonly iban?: string;
  readonly otherAccountId?: string;
  readonly bic?: string;
  readonly creditorSchemeId?: string;
}

export interface CamtReferences {
  readonly msgId?: string;
  readonly acctSvcrRef?: string;
  readonly pmtInfId?: string;
  readonly instrId?: string;
  /** Cleaned EndToEndId (undefined when literal 'NOTPROVIDED'). */
  readonly endToEndId?: string;
  /** Raw EndToEndId preserving 'NOTPROVIDED' for inspector audit. */
  readonly endToEndIdRaw?: string;
  readonly txId?: string;
  readonly mndtId?: string;
  readonly chqNb?: string;
  readonly uetr?: string;
}

export interface ParsedRemittanceTag {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly dialect: 'dk-sepa' | 'abn-amro';
}

export interface ParsedRemittanceTags {
  readonly dialect: 'dk-sepa' | 'abn-amro' | 'none';
  readonly tags: readonly ParsedRemittanceTag[];
  readonly cleanSummary?: string;
}

export interface CamtRemittance {
  readonly unstructured: readonly string[];
  readonly structuredRef?: string;
  readonly structuredIssuer?: string;
  readonly additionalInfo: readonly string[];
  readonly parsedTags: ParsedRemittanceTags;
}

export interface CamtTransactionDetail {
  readonly id: string;
  readonly amount?: MoneyAmount;
  readonly creditDebit?: CreditDebitIndicator;
  readonly references: CamtReferences;
  readonly debtor?: CamtParty;
  readonly ultimateDebtor?: CamtParty;
  readonly creditor?: CamtParty;
  readonly ultimateCreditor?: CamtParty;
  readonly counterparty?: CamtParty;
  readonly purposeCode?: string;
  readonly remittance: CamtRemittance;
  readonly additionalTxInfo?: string;
  readonly bkTxCd?: CamtBankTransactionCode;
}

export interface CamtBatchInfo {
  readonly msgId?: string;
  readonly pmtInfId?: string;
  readonly numberOfTxs?: number;
  readonly totalAmount?: MoneyAmount;
  readonly creditDebit?: CreditDebitIndicator;
}

export interface CamtEntry {
  readonly id: string;
  /** Deterministic, zero-PII hash stable across reloads & re-uploads (for tagging). */
  readonly fingerprint: string;
  readonly index: number;
  readonly entryRef?: string;
  readonly acctSvcrRef?: string;
  readonly amount: MoneyAmount;
  readonly creditDebit: CreditDebitIndicator;
  readonly isReversal: boolean;
  readonly status: EntryStatus;
  readonly bookingDate?: string;
  readonly valueDate?: string;
  readonly bkTxCd: CamtBankTransactionCode;
  readonly additionalInfo?: string;
  readonly batch?: CamtBatchInfo;
  readonly txDetails: readonly CamtTransactionDetail[];
  readonly counterparty?: CamtParty;
  readonly primaryRemittance: string;
  readonly structuredRef?: string;
  readonly parsedTags: ParsedRemittanceTags;
  readonly endToEndId?: string;
  readonly endToEndIdRaw?: string;
  readonly uetr?: string;
  readonly mandateId?: string;
  readonly rawXml: string;
  readonly searchText: string;
}

export interface CamtTransactionsSummary {
  readonly totalEntriesCount?: number;
  readonly totalEntriesSum?: string;
  readonly totalNetEntryAmount?: MoneyAmount;
  readonly totalCreditCount?: number;
  readonly totalCreditSum?: string;
  readonly totalDebitCount?: number;
  readonly totalDebitSum?: string;
}

export interface ReconciliationResult {
  readonly status: ReconciliationStatus;
  readonly currency: string;
  readonly openingBalance?: CamtBalance;
  readonly closingBalance?: CamtBalance;
  readonly availableBalance?: CamtBalance;
  readonly bookedCreditTotal: MoneyAmount;
  readonly bookedDebitTotal: MoneyAmount;
  readonly bookedNetTotal: MoneyAmount;
  readonly bookedCreditCount: number;
  readonly bookedDebitCount: number;
  readonly bookedCount: number;
  readonly pendingCount: number;
  readonly infoCount: number;
  readonly expectedClosing?: MoneyAmount;
  readonly delta?: MoneyAmount;
  readonly summaryMismatches: readonly string[];
}

export interface CamtStatement {
  readonly id: string;
  readonly statementId: string;
  readonly electronicSeqNb?: string;
  readonly legalSeqNb?: string;
  readonly createdAt?: string;
  readonly fromDate?: string;
  readonly toDate?: string;
  readonly periodDerived: boolean;
  readonly account: CamtAccount;
  readonly currency: string;
  readonly balances: readonly CamtBalance[];
  readonly transactionsSummary?: CamtTransactionsSummary;
  readonly entries: readonly CamtEntry[];
  readonly reconciliation: ReconciliationResult;
  readonly years: readonly string[];
}

export interface EmbeddedTagDef {
  readonly id: string;
  readonly name: string;
  readonly color?: string;
}

export interface EmbeddedTagAssignment {
  readonly fingerprint: string;
  readonly stmtIndex?: number;
  readonly ntryIndex?: number;
  readonly tagIds: readonly string[];
  readonly pdfUrl?: string;
}

export interface EmbeddedTagBundle {
  readonly version: 1;
  readonly tags: readonly EmbeddedTagDef[];
  readonly assignments: readonly EmbeddedTagAssignment[];
}

export interface CamtDocument {
  readonly fileName: string;
  readonly schemaVersion: string;
  readonly namespaceUri?: string;
  readonly encoding: string;
  readonly groupHeader: CamtGroupHeader;
  readonly statements: readonly CamtStatement[];
  readonly warnings: readonly ParseWarning[];
  readonly embeddedTags?: EmbeddedTagBundle;
}
