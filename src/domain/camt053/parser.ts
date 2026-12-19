import { resolveBankTransactionCode } from './bkTxCd';
import { parseEmbeddedTagsFromBkToCstmrStmt } from './embeddedTags';
import { decodeXmlBuffer } from './encoding';
import { assignEntryFingerprints } from './fingerprint';
import { parseMoney, zeroMoney, type MoneyAmount } from './money';
import { reconcileStatement } from './reconcile';
import { parseRemittanceTags } from './remittanceTags';
import type {
  CamtAccount,
  CamtBalance,
  CamtBankTransactionCode,
  CamtBatchInfo,
  CamtDocument,
  CamtEntry,
  CamtGroupHeader,
  CamtPagination,
  CamtParty,
  CamtReferences,
  CamtRemittance,
  CamtStatement,
  CamtTransactionDetail,
  CamtTransactionsSummary,
  CreditDebitIndicator,
  EntryStatus,
  ParseWarning,
} from './types';

export type CamtParseErrorCode =
  'XML_SYNTAX_ERROR' | 'UNSUPPORTED_MESSAGE_TYPE' | 'MISSING_STATEMENTS';

export class CamtParseError extends Error {
  readonly code: CamtParseErrorCode;
  readonly detectedMessageType?: string;

  constructor(code: CamtParseErrorCode, message: string, detectedMessageType?: string) {
    super(message);
    this.name = 'CamtParseError';
    this.code = code;
    this.detectedMessageType = detectedMessageType;
  }
}

const CAMT053_NS_REGEX = /camt\.053\.001\.(\d{2})$/i;
const ISO_MSG_NS_REGEX = /urn:iso:std:iso:20022:tech:xsd:([a-z]{4}\.\d{3}\.\d{3}\.\d{2})/i;
const ISO_DATE_PREFIX_REGEX = /^(\d{4}-\d{2}-\d{2})/;

function childElements(parent: Element | null | undefined, localName: string): Element[] {
  if (!parent) return [];
  const result: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i]!;
    if (child.localName === localName) {
      result.push(child);
    }
  }
  return result;
}

function firstChild(parent: Element | null | undefined, localName: string): Element | undefined {
  if (!parent) return undefined;
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i]!;
    if (child.localName === localName) {
      return child;
    }
  }
  return undefined;
}

function childByPath(
  parent: Element | null | undefined,
  path: readonly string[],
): Element | undefined {
  let current: Element | undefined = parent ?? undefined;
  for (const segment of path) {
    current = firstChild(current, segment);
    if (!current) return undefined;
  }
  return current;
}

function textOf(el: Element | null | undefined): string | undefined {
  const val = el?.textContent?.trim();
  return val && val.length > 0 ? val : undefined;
}

function textAt(parent: Element | null | undefined, path: readonly string[]): string | undefined {
  return textOf(childByPath(parent, path));
}

function parseIsoDateOnly(raw?: string): string | undefined {
  if (!raw) return undefined;
  const match = ISO_DATE_PREFIX_REGEX.exec(raw.trim());
  return match?.[1];
}

function extractDateNode(parent: Element | null | undefined, tagName: string): string | undefined {
  const container = firstChild(parent, tagName);
  if (!container) return undefined;
  return parseIsoDateOnly(
    textAt(container, ['Dt']) ?? textAt(container, ['DtTm']) ?? textOf(container),
  );
}

function parseCreditDebit(
  raw: string | undefined,
  fallback: CreditDebitIndicator,
  warnings: ParseWarning[],
  path: string,
): CreditDebitIndicator {
  if (raw === 'CRDT' || raw === 'DBIT') {
    return raw;
  }
  if (raw !== undefined) {
    warnings.push({
      code: 'INVALID_CDT_DBT_IND',
      message: `Unexpected CdtDbtInd "${raw}"; defaulted to ${fallback}.`,
      path,
    });
  }
  return fallback;
}

function parseAmountNode(
  amtEl: Element | undefined,
  creditDebit: CreditDebitIndicator,
  fallbackCurrency: string,
  warnings: ParseWarning[],
  path: string,
): MoneyAmount {
  const rawText = textOf(amtEl);
  const currency = amtEl?.getAttribute('Ccy')?.trim().toUpperCase() || fallbackCurrency || 'EUR';
  if (!rawText) {
    warnings.push({
      code: 'MISSING_AMOUNT',
      message: `Missing amount value; defaulted to 0 ${currency}.`,
      path,
    });
    return zeroMoney(currency);
  }
  try {
    return parseMoney(rawText, currency, creditDebit === 'DBIT' ? -1 : 1);
  } catch {
    warnings.push({
      code: 'INVALID_AMOUNT',
      message: `Could not parse amount "${rawText}"; defaulted to 0 ${currency}.`,
      path,
    });
    return zeroMoney(currency);
  }
}

function readBic(finInstnEl: Element | undefined): string | undefined {
  return textAt(finInstnEl, ['BICFI']) ?? textAt(finInstnEl, ['BIC']);
}

function readEntryStatus(ntryEl: Element): EntryStatus {
  const stsEl = firstChild(ntryEl, 'Sts');
  if (!stsEl) return 'BOOK';
  return (
    textAt(stsEl, ['Cd']) ??
    textAt(stsEl, ['Prtry']) ??
    textOf(stsEl) ??
    'BOOK'
  ).toUpperCase();
}

function parseBkTxCd(el: Element | undefined): CamtBankTransactionCode {
  const domn = firstChild(el, 'Domn');
  const fmly = firstChild(domn, 'Fmly');
  const prtry = firstChild(el, 'Prtry');
  return resolveBankTransactionCode({
    domain: textAt(domn, ['Cd']),
    family: textAt(fmly, ['Cd']),
    subFamily: textAt(fmly, ['SubFmlyCd']),
    proprietaryCode: textAt(prtry, ['Cd']),
    proprietaryIssuer: textAt(prtry, ['Issr']),
  });
}

function parseParty(
  rltdPtiesEl: Element | undefined,
  partyTag: string,
  acctTag?: string,
  agtEl?: Element,
): CamtParty | undefined {
  const partyContainer = firstChild(rltdPtiesEl, partyTag);
  // camt.053.001.08+ wraps party in <Pty> (or <Agt>); v02-07 uses direct <Nm>
  const partyNode =
    firstChild(partyContainer, 'Pty') ?? firstChild(partyContainer, 'Agt') ?? partyContainer;

  const name =
    textAt(partyNode, ['Nm']) ??
    textAt(partyNode, ['FinInstnId', 'Nm']) ??
    textAt(partyContainer, ['Nm']);

  const acctEl = acctTag ? firstChild(rltdPtiesEl, acctTag) : undefined;
  const iban = textAt(acctEl, ['Id', 'IBAN'])?.replace(/\s+/g, '').toUpperCase();
  const otherAccountId = textAt(acctEl, ['Id', 'Othr', 'Id']);
  const bic =
    readBic(firstChild(agtEl, 'FinInstnId')) ?? readBic(firstChild(partyNode, 'FinInstnId'));

  const creditorSchemeId =
    textAt(partyNode, ['Id', 'PrvtId', 'Othr', 'Id']) ??
    textAt(partyNode, ['Id', 'OrgId', 'Othr', 'Id']);

  if (!name && !iban && !otherAccountId && !bic && !creditorSchemeId) {
    return undefined;
  }

  return Object.freeze({
    name,
    iban,
    otherAccountId,
    bic,
    creditorSchemeId,
  });
}

function parseReferences(refsEl: Element | undefined): CamtReferences {
  const endToEndIdRaw = textAt(refsEl, ['EndToEndId']);
  const endToEndId =
    endToEndIdRaw && endToEndIdRaw.toUpperCase() !== 'NOTPROVIDED' ? endToEndIdRaw : undefined;

  return Object.freeze({
    msgId: textAt(refsEl, ['MsgId']),
    acctSvcrRef: textAt(refsEl, ['AcctSvcrRef']),
    pmtInfId: textAt(refsEl, ['PmtInfId']),
    instrId: textAt(refsEl, ['InstrId']),
    endToEndId,
    endToEndIdRaw,
    txId: textAt(refsEl, ['TxId']),
    mndtId: textAt(refsEl, ['MndtId']),
    chqNb: textAt(refsEl, ['ChqNb']),
    uetr: textAt(refsEl, ['UETR']),
  });
}

function parseRemittance(rmtInfEl: Element | undefined): CamtRemittance {
  const unstructured = childElements(rmtInfEl, 'Ustrd')
    .map((el) => textOf(el))
    .filter((v): v is string => Boolean(v));

  let structuredRef: string | undefined;
  let structuredIssuer: string | undefined;
  const additionalInfo: string[] = [];

  for (const strdEl of childElements(rmtInfEl, 'Strd')) {
    const cdtrRefInf = firstChild(strdEl, 'CdtrRefInf');
    if (!structuredRef) {
      structuredRef = textAt(cdtrRefInf, ['Ref']);
      structuredIssuer = textAt(cdtrRefInf, ['Tp', 'Issr']);
    }
    for (const addtl of childElements(strdEl, 'AddtlRmtInf')) {
      const txt = textOf(addtl);
      if (txt) additionalInfo.push(txt);
    }
  }

  const parsedTags = parseRemittanceTags([...unstructured, ...additionalInfo]);

  return Object.freeze({
    unstructured: Object.freeze(unstructured),
    structuredRef,
    structuredIssuer,
    additionalInfo: Object.freeze(additionalInfo),
    parsedTags,
  });
}

function parseTxDetail(
  txEl: Element,
  entryId: string,
  txIndex: number,
  entryDirection: CreditDebitIndicator,
  statementCurrency: string,
  warnings: ParseWarning[],
): CamtTransactionDetail {
  const references = parseReferences(firstChild(txEl, 'Refs'));
  const txDirectionRaw = textAt(txEl, ['CdtDbtInd']);
  const creditDebit = txDirectionRaw
    ? parseCreditDebit(
        txDirectionRaw,
        entryDirection,
        warnings,
        `${entryId}.TxDtls[${txIndex}].CdtDbtInd`,
      )
    : entryDirection;

  // v03+ direct <Amt>; v02 <AmtDtls><TxAmt><Amt>
  const amtEl = firstChild(txEl, 'Amt') ?? childByPath(txEl, ['AmtDtls', 'TxAmt', 'Amt']);
  const amount = amtEl
    ? parseAmountNode(
        amtEl,
        creditDebit,
        statementCurrency,
        warnings,
        `${entryId}.TxDtls[${txIndex}].Amt`,
      )
    : undefined;

  const rltdPties = firstChild(txEl, 'RltdPties');
  const rltdAgts = firstChild(txEl, 'RltdAgts');
  const debtor = parseParty(rltdPties, 'Dbtr', 'DbtrAcct', firstChild(rltdAgts, 'DbtrAgt'));
  const ultimateDebtor = parseParty(rltdPties, 'UltmtDbtr');
  const creditor = parseParty(rltdPties, 'Cdtr', 'CdtrAcct', firstChild(rltdAgts, 'CdtrAgt'));
  const ultimateCreditor = parseParty(rltdPties, 'UltmtCdtr');

  const counterparty =
    creditDebit === 'CRDT' ? (debtor ?? ultimateDebtor) : (creditor ?? ultimateCreditor);

  const remittance = parseRemittance(firstChild(txEl, 'RmtInf'));
  const purposeCode = textAt(txEl, ['Purp', 'Cd']) ?? textAt(txEl, ['Purp', 'Prtry']);
  const additionalTxInfo = textAt(txEl, ['AddtlTxInf']);
  const bkTxCdEl = firstChild(txEl, 'BkTxCd');
  const bkTxCd = bkTxCdEl ? parseBkTxCd(bkTxCdEl) : undefined;

  return Object.freeze({
    id: `${entryId}-tx-${txIndex}`,
    amount,
    creditDebit,
    references,
    debtor,
    ultimateDebtor,
    creditor,
    ultimateCreditor,
    counterparty,
    purposeCode,
    remittance,
    additionalTxInfo,
    bkTxCd,
  });
}

function serializeRawXml(el: Element): string {
  return new XMLSerializer().serializeToString(el);
}

function derivePartyFromAbnTags(tags: CamtEntry['parsedTags']): CamtParty | undefined {
  if (tags.dialect !== 'abn-amro') return undefined;
  const name = tags.tags.find((t) => t.key === 'NAME')?.value;
  const iban = tags.tags
    .find((t) => t.key === 'IBAN')
    ?.value.replace(/\s+/g, '')
    .toUpperCase();
  const bic = tags.tags.find((t) => t.key === 'BIC')?.value;
  if (!name && !iban && !bic) return undefined;
  return Object.freeze({ name, iban, bic });
}

function parseEntry(
  ntryEl: Element,
  stmtId: string,
  index: number,
  statementCurrency: string,
  warnings: ParseWarning[],
): CamtEntry {
  const id = `${stmtId}-ntry-${index}`;
  const creditDebit = parseCreditDebit(
    textAt(ntryEl, ['CdtDbtInd']),
    'CRDT',
    warnings,
    `${id}.CdtDbtInd`,
  );
  const amount = parseAmountNode(
    firstChild(ntryEl, 'Amt'),
    creditDebit,
    statementCurrency,
    warnings,
    `${id}.Amt`,
  );

  const rvslRaw = textAt(ntryEl, ['RvslInd'])?.toLowerCase();
  const isReversal = rvslRaw === 'true' || rvslRaw === '1';
  const status = readEntryStatus(ntryEl);
  const bookingDate = extractDateNode(ntryEl, 'BookgDt');
  const valueDate = extractDateNode(ntryEl, 'ValDt');
  const entryRef = textAt(ntryEl, ['NtryRef']);
  const acctSvcrRef = textAt(ntryEl, ['AcctSvcrRef']);
  const bkTxCd = parseBkTxCd(firstChild(ntryEl, 'BkTxCd'));
  const additionalInfo = textAt(ntryEl, ['AddtlNtryInf']);

  let batch: CamtBatchInfo | undefined;
  const txDetails: CamtTransactionDetail[] = [];

  for (const ntryDtlsEl of childElements(ntryEl, 'NtryDtls')) {
    const btchEl = firstChild(ntryDtlsEl, 'Btch');
    if (btchEl && !batch) {
      const nbRaw = textAt(btchEl, ['NbOfTxs']);
      const parsedNb = nbRaw ? Number.parseInt(nbRaw, 10) : undefined;
      const btchDirRaw = textAt(btchEl, ['CdtDbtInd']);
      const btchDir = btchDirRaw
        ? parseCreditDebit(btchDirRaw, creditDebit, warnings, `${id}.Btch.CdtDbtInd`)
        : creditDebit;
      const btchAmtEl = firstChild(btchEl, 'TtlAmt');
      batch = Object.freeze({
        msgId: textAt(btchEl, ['MsgId']),
        pmtInfId: textAt(btchEl, ['PmtInfId']),
        numberOfTxs: Number.isFinite(parsedNb) ? parsedNb : undefined,
        totalAmount: btchAmtEl
          ? parseAmountNode(btchAmtEl, btchDir, statementCurrency, warnings, `${id}.Btch.TtlAmt`)
          : undefined,
        creditDebit: btchDir,
      });
    }

    for (const txEl of childElements(ntryDtlsEl, 'TxDtls')) {
      txDetails.push(
        parseTxDetail(txEl, id, txDetails.length, creditDebit, statementCurrency, warnings),
      );
    }
  }

  const firstTx = txDetails[0];
  const isBatch =
    txDetails.length > 1 || (batch?.numberOfTxs !== undefined && batch.numberOfTxs > 1);

  const combinedLines: string[] = [];
  if (firstTx) {
    combinedLines.push(...firstTx.remittance.unstructured, ...firstTx.remittance.additionalInfo);
    if (firstTx.additionalTxInfo) combinedLines.push(firstTx.additionalTxInfo);
  }
  if (additionalInfo) combinedLines.push(additionalInfo);

  const parsedTags =
    firstTx && firstTx.remittance.parsedTags.dialect !== 'none'
      ? firstTx.remittance.parsedTags
      : parseRemittanceTags(combinedLines);

  const counterparty = isBatch
    ? undefined
    : (firstTx?.counterparty ?? derivePartyFromAbnTags(parsedTags));

  const structuredRef = firstTx?.remittance.structuredRef;

  let primaryRemittance = '';
  if (isBatch) {
    const parts = [additionalInfo, batch?.msgId].filter(Boolean);
    const count = batch?.numberOfTxs ?? txDetails.length;
    primaryRemittance = parts.join(' · ') || `${count} batch transactions`;
  } else if (parsedTags.cleanSummary) {
    primaryRemittance = parsedTags.cleanSummary;
  } else if (firstTx && firstTx.remittance.unstructured.length > 0) {
    primaryRemittance = firstTx.remittance.unstructured.join(' · ');
  } else if (additionalInfo) {
    primaryRemittance = additionalInfo;
  } else if (firstTx?.additionalTxInfo) {
    primaryRemittance = firstTx.additionalTxInfo;
  } else if (structuredRef) {
    primaryRemittance = structuredRef;
  } else {
    primaryRemittance = bkTxCd.label;
  }

  const endToEndId = firstTx?.references.endToEndId;
  const endToEndIdRaw = firstTx?.references.endToEndIdRaw;
  const uetr = firstTx?.references.uetr;
  const mandateId = firstTx?.references.mndtId;
  const rawXml = serializeRawXml(ntryEl);

  const searchChunks: Array<string | undefined> = [
    entryRef,
    acctSvcrRef,
    bookingDate,
    valueDate,
    status,
    bkTxCd.label,
    bkTxCd.isoCode,
    bkTxCd.proprietaryCode,
    additionalInfo,
    primaryRemittance,
    structuredRef,
    counterparty?.name,
    counterparty?.iban,
    counterparty?.otherAccountId,
    counterparty?.bic,
    endToEndId,
    uetr,
    mandateId,
    batch?.msgId,
    batch?.pmtInfId,
    amount.raw,
    amount.currency,
  ];
  for (const tx of txDetails) {
    searchChunks.push(
      tx.counterparty?.name,
      tx.counterparty?.iban,
      tx.references.endToEndId,
      tx.references.uetr,
      tx.references.mndtId,
      tx.remittance.structuredRef,
      ...tx.remittance.unstructured,
    );
  }
  const searchText = searchChunks.filter(Boolean).join(' ').toLowerCase();

  return Object.freeze({
    id,
    fingerprint: '',
    index,
    entryRef,
    acctSvcrRef,
    amount,
    creditDebit,
    isReversal,
    status,
    bookingDate,
    valueDate,
    bkTxCd,
    additionalInfo,
    batch,
    txDetails: Object.freeze(txDetails),
    counterparty,
    primaryRemittance,
    structuredRef,
    parsedTags,
    endToEndId,
    endToEndIdRaw,
    uetr,
    mandateId,
    rawXml,
    searchText,
  });
}

function parseAccount(acctEl: Element | undefined): CamtAccount {
  const iban = textAt(acctEl, ['Id', 'IBAN'])?.replace(/\s+/g, '').toUpperCase();
  const otherId = textAt(acctEl, ['Id', 'Othr', 'Id']);
  const currency = textAt(acctEl, ['Ccy'])?.toUpperCase();
  const name = textAt(acctEl, ['Nm']);
  const ownerName = textAt(acctEl, ['Ownr', 'Nm']);
  const bic = readBic(childByPath(acctEl, ['Svcr', 'FinInstnId']));
  return Object.freeze({ iban, otherId, currency, name, ownerName, bic });
}

function parseBalances(
  stmtEl: Element,
  stmtId: string,
  fallbackCurrency: string,
  warnings: ParseWarning[],
): CamtBalance[] {
  const result: CamtBalance[] = [];
  const balEls = childElements(stmtEl, 'Bal');
  for (let i = 0; i < balEls.length; i += 1) {
    const balEl = balEls[i]!;
    const code = (
      textAt(balEl, ['Tp', 'CdOrPrtry', 'Cd']) ??
      textAt(balEl, ['Tp', 'CdOrPrtry', 'Prtry']) ??
      'OTHR'
    ).toUpperCase();
    const creditDebit = parseCreditDebit(
      textAt(balEl, ['CdtDbtInd']),
      'CRDT',
      warnings,
      `${stmtId}.Bal[${i}].CdtDbtInd`,
    );
    const amount = parseAmountNode(
      firstChild(balEl, 'Amt'),
      creditDebit,
      fallbackCurrency,
      warnings,
      `${stmtId}.Bal[${i}].Amt`,
    );
    const date = extractDateNode(balEl, 'Dt');
    result.push(Object.freeze({ code, amount, creditDebit, date }));
  }
  return result;
}

function parseTransactionsSummary(
  summaryEl: Element | undefined,
  currency: string,
  warnings: ParseWarning[],
  stmtId: string,
): CamtTransactionsSummary | undefined {
  if (!summaryEl) return undefined;

  const parseCount = (raw?: string): number | undefined => {
    if (!raw) return undefined;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : undefined;
  };

  const ttl = firstChild(summaryEl, 'TtlNtries');
  const ttlCdt = firstChild(summaryEl, 'TtlCdtNtries');
  const ttlDbt = firstChild(summaryEl, 'TtlDbtNtries');

  const netAmtRaw = textAt(ttl, ['TtlNetNtryAmt']);
  const netDirRaw = textAt(ttl, ['CdtDbtInd']);
  let totalNetEntryAmount: MoneyAmount | undefined;
  if (netAmtRaw) {
    const dir = parseCreditDebit(netDirRaw, 'CRDT', warnings, `${stmtId}.TxsSummry.CdtDbtInd`);
    try {
      totalNetEntryAmount = parseMoney(netAmtRaw, currency, dir === 'DBIT' ? -1 : 1);
    } catch {
      warnings.push({
        code: 'INVALID_SUMMARY_NET',
        message: `Could not parse TxsSummry TtlNetNtryAmt "${netAmtRaw}".`,
        path: `${stmtId}.TxsSummry`,
      });
    }
  }

  return Object.freeze({
    totalEntriesCount: parseCount(textAt(ttl, ['NbOfNtries'])),
    totalEntriesSum: textAt(ttl, ['Sum']),
    totalNetEntryAmount,
    totalCreditCount: parseCount(textAt(ttlCdt, ['NbOfNtries'])),
    totalCreditSum: textAt(ttlCdt, ['Sum']),
    totalDebitCount: parseCount(textAt(ttlDbt, ['NbOfNtries'])),
    totalDebitSum: textAt(ttlDbt, ['Sum']),
  });
}

function parseStatement(
  stmtEl: Element,
  fileIdPrefix: string,
  stmtIndex: number,
  warnings: ParseWarning[],
): CamtStatement {
  const statementId = textAt(stmtEl, ['Id']) ?? `STMT-${stmtIndex + 1}`;
  const id = `${fileIdPrefix}-stmt-${stmtIndex}`;
  const electronicSeqNb = textAt(stmtEl, ['ElctrncSeqNb']);
  const legalSeqNb = textAt(stmtEl, ['LglSeqNb']);
  const createdAt = textAt(stmtEl, ['CreDtTm']);
  const account = parseAccount(firstChild(stmtEl, 'Acct'));

  // Determine statement currency from Account -> first Balance -> first Entry -> EUR fallback
  const firstBalCcy = firstChild(firstChild(stmtEl, 'Bal'), 'Amt')
    ?.getAttribute('Ccy')
    ?.trim()
    .toUpperCase();
  const firstNtryCcy = firstChild(firstChild(stmtEl, 'Ntry'), 'Amt')
    ?.getAttribute('Ccy')
    ?.trim()
    .toUpperCase();
  const currency = account.currency ?? firstBalCcy ?? firstNtryCcy ?? 'EUR';

  const balances = parseBalances(stmtEl, id, currency, warnings);
  const transactionsSummary = parseTransactionsSummary(
    firstChild(stmtEl, 'TxsSummry'),
    currency,
    warnings,
    id,
  );

  const ntryEls = childElements(stmtEl, 'Ntry');
  const parsedEntries: CamtEntry[] = [];
  for (let i = 0; i < ntryEls.length; i += 1) {
    parsedEntries.push(parseEntry(ntryEls[i]!, id, i, currency, warnings));
  }
  const entries = assignEntryFingerprints(account, statementId, parsedEntries);

  const reconciliation = reconcileStatement(balances, entries, currency, transactionsSummary);

  // Period: explicit FrToDt or derived from balances / entries
  let fromDate = parseIsoDateOnly(textAt(stmtEl, ['FrToDt', 'FrDtTm']));
  let toDate = parseIsoDateOnly(textAt(stmtEl, ['FrToDt', 'ToDtTm']));
  let periodDerived = false;

  if (!fromDate || !toDate) {
    const candidateDates = [
      ...entries.map((e) => e.bookingDate).filter((d): d is string => Boolean(d)),
      ...[reconciliation.openingBalance?.date, reconciliation.closingBalance?.date].filter(
        (d): d is string => Boolean(d),
      ),
    ].sort();

    if (candidateDates.length > 0) {
      fromDate = fromDate ?? candidateDates[0];
      toDate = toDate ?? candidateDates[candidateDates.length - 1];
      periodDerived = true;
    }
  }

  const yearSet = new Set<string>();
  for (const entry of entries) {
    if (entry.bookingDate && entry.bookingDate.length >= 4) {
      yearSet.add(entry.bookingDate.slice(0, 4));
    }
  }
  if (yearSet.size === 0) {
    const fallbackYear = (toDate ?? fromDate ?? parseIsoDateOnly(createdAt))?.slice(0, 4);
    if (fallbackYear) {
      yearSet.add(fallbackYear);
    }
  }
  const years = Array.from(yearSet).sort((a, b) => b.localeCompare(a));

  return Object.freeze({
    id,
    statementId,
    electronicSeqNb,
    legalSeqNb,
    createdAt,
    fromDate,
    toDate,
    periodDerived,
    account,
    currency,
    balances: Object.freeze(balances),
    transactionsSummary,
    entries: Object.freeze(entries),
    reconciliation,
    years: Object.freeze(years),
  });
}

function parseGroupHeader(grpHdrEl: Element | undefined): CamtGroupHeader {
  const pgntnEl = firstChild(grpHdrEl, 'MsgPgntn');
  let pagination: CamtPagination | undefined;
  if (pgntnEl) {
    const pageNumber = textAt(pgntnEl, ['PgNb']) ?? '1';
    const lastPageRaw = textAt(pgntnEl, ['LastPgInd'])?.toLowerCase();
    pagination = Object.freeze({
      pageNumber,
      lastPage: lastPageRaw === 'true' || lastPageRaw === '1',
    });
  }
  return Object.freeze({
    msgId: textAt(grpHdrEl, ['MsgId']) ?? 'UNKNOWN',
    createdAt: textAt(grpHdrEl, ['CreDtTm']),
    pagination,
    additionalInfo: textAt(grpHdrEl, ['AddtlInf']),
  });
}

function detectParserError(doc: Document): string | undefined {
  const errEl = doc.getElementsByTagName('parsererror')[0];
  if (!errEl) return undefined;
  return errEl.textContent?.replace(/\s+/g, ' ').trim() || 'Malformed XML document.';
}

/**
 * Parses a decoded CAMT.053 XML string using native browser/jsdom `DOMParser`.
 * Supports `camt.053.001.02` through `camt.053.001.10`.
 */
export function parseCamt053Xml(
  xmlText: string,
  fileName: string,
  encoding = 'UTF-8',
  initialWarnings: readonly ParseWarning[] = [],
  fileIdPrefix = 'doc',
): CamtDocument {
  const warnings: ParseWarning[] = [...initialWarnings];

  if (!xmlText.trim()) {
    throw new CamtParseError('XML_SYNTAX_ERROR', `File "${fileName}" is empty.`);
  }

  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserErr = detectParserError(doc);
  if (parserErr) {
    throw new CamtParseError('XML_SYNTAX_ERROR', `Invalid XML in "${fileName}": ${parserErr}`);
  }

  const root = doc.documentElement;
  const namespaceUri = root.namespaceURI ?? undefined;

  const isoMatch = namespaceUri ? ISO_MSG_NS_REGEX.exec(namespaceUri) : null;
  const detectedIsoType = isoMatch?.[1]?.toLowerCase();
  if (detectedIsoType && !detectedIsoType.startsWith('camt.053.')) {
    throw new CamtParseError(
      'UNSUPPORTED_MESSAGE_TYPE',
      `Not a CAMT.053 bank statement — detected ISO 20022 message "${detectedIsoType}".`,
      detectedIsoType,
    );
  }

  const bkToCstmrStmt =
    root.localName === 'BkToCstmrStmt' ? root : firstChild(root, 'BkToCstmrStmt');
  if (!bkToCstmrStmt) {
    const firstRootChild = root.children[0]?.localName;
    const hint = firstRootChild ? ` (found <${firstRootChild}>)` : '';
    throw new CamtParseError(
      'UNSUPPORTED_MESSAGE_TYPE',
      `Not a valid CAMT.053 document: missing <BkToCstmrStmt> root element${hint}.`,
      firstRootChild,
    );
  }

  let schemaVersion = 'unknown';
  const versionMatch = namespaceUri ? CAMT053_NS_REGEX.exec(namespaceUri) : null;
  if (versionMatch) {
    const minor = Number.parseInt(versionMatch[1]!, 10);
    schemaVersion = `camt.053.001.${versionMatch[1]}`;
    if (minor < 2 || minor > 10) {
      warnings.push({
        code: 'UNRECOGNIZED_SCHEMA_VERSION',
        message: `Schema version "${schemaVersion}" is outside the tested range (001.02–001.10); parsed using compatibility mode.`,
      });
    }
  } else {
    warnings.push({
      code: 'MISSING_SCHEMA_NAMESPACE',
      message: 'Missing or non-standard CAMT.053 XML namespace; parsed using local element names.',
    });
  }

  const groupHeader = parseGroupHeader(firstChild(bkToCstmrStmt, 'GrpHdr'));
  const stmtEls = childElements(bkToCstmrStmt, 'Stmt');
  if (stmtEls.length === 0) {
    throw new CamtParseError(
      'MISSING_STATEMENTS',
      `CAMT.053 file "${fileName}" contains no <Stmt> statement elements.`,
    );
  }

  const statements = stmtEls.map((stmtEl, idx) =>
    parseStatement(stmtEl, fileIdPrefix, idx, warnings),
  );
  const embeddedTags = parseEmbeddedTagsFromBkToCstmrStmt(bkToCstmrStmt);

  return Object.freeze({
    fileName,
    schemaVersion,
    namespaceUri,
    encoding,
    groupHeader,
    statements: Object.freeze(statements),
    warnings: Object.freeze(warnings),
    embeddedTags,
  });
}

/**
 * Decodes raw XML file bytes (handling BOM & ISO-8859-1/UTF-8 declarations)
 * and parses the CAMT.053 document.
 */
export function parseCamt053Buffer(
  buffer: ArrayBuffer,
  fileName: string,
  fileIdPrefix = 'doc',
): CamtDocument {
  const decoded = decodeXmlBuffer(buffer);
  const initialWarnings = decoded.warning ? [decoded.warning] : [];
  return parseCamt053Xml(decoded.text, fileName, decoded.encoding, initialWarnings, fileIdPrefix);
}
