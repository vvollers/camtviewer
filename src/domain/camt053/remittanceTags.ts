import type { ParsedRemittanceTag, ParsedRemittanceTags } from './types';

const DK_TAG_LABELS: Record<string, string> = {
  EREF: 'End-to-End Ref',
  KREF: 'Customer Ref',
  MREF: 'Mandate Ref',
  CRED: 'Creditor ID',
  DEBT: 'Debtor ID',
  COAM: 'Compensation Amt',
  OAMT: 'Original Amt',
  SVWZ: 'Payment Purpose',
  ABWA: 'Ultimate Debtor',
  ABWE: 'Ultimate Creditor',
  BREF: 'Bank Ref',
  RREF: 'Return Ref',
};

const ABN_TAG_LABELS: Record<string, string> = {
  TRTP: 'Transaction Type',
  IBAN: 'Counterparty IBAN',
  BIC: 'Counterparty BIC',
  NAME: 'Counterparty Name',
  REMI: 'Remittance Info',
  EREF: 'End-to-End Ref',
  MARF: 'Mandate Ref',
  CSID: 'Creditor Scheme ID',
  ORDP: 'Ordering Party',
  BENM: 'Beneficiary',
  ULTD: 'Ultimate Debtor',
  ULTC: 'Ultimate Creditor',
  PURP: 'Purpose',
  ID: 'Identifier',
};

const DK_TAG_REGEX = /\b(EREF|KREF|MREF|CRED|DEBT|COAM|OAMT|SVWZ|ABWA|ABWE|BREF|RREF)\+/g;

function parseGermanDkTags(input: string): ParsedRemittanceTags | null {
  const matches: Array<{ key: string; start: number; valueStart: number }> = [];
  DK_TAG_REGEX.lastIndex = 0;

  let match = DK_TAG_REGEX.exec(input);
  while (match !== null) {
    matches.push({
      key: match[1]!,
      start: match.index,
      valueStart: match.index + match[0].length,
    });
    match = DK_TAG_REGEX.exec(input);
  }

  if (matches.length === 0) {
    return null;
  }

  const tags: ParsedRemittanceTag[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i]!;
    const next = matches[i + 1];
    const rawVal = input.slice(current.valueStart, next ? next.start : input.length).trim();
    if (rawVal.length > 0) {
      tags.push(
        Object.freeze({
          key: current.key,
          label: DK_TAG_LABELS[current.key]!,
          value: rawVal,
          dialect: 'dk-sepa',
        }),
      );
    }
  }

  if (tags.length === 0) {
    return null;
  }

  const svwz = tags.find((t) => t.key === 'SVWZ')?.value;
  return Object.freeze({
    dialect: 'dk-sepa',
    tags: Object.freeze(tags),
    cleanSummary: svwz ?? tags[0]?.value,
  });
}

function parseAbnAmroTags(input: string): ParsedRemittanceTags | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) {
    return null;
  }

  // Split by /KEY/ tokens where KEY is a known ABN AMRO slash tag
  const tokenRegex = /\/([A-Z]{2,4})\//g;
  const markers: Array<{ key: string; start: number; valueStart: number }> = [];
  let match = tokenRegex.exec(trimmed);
  while (match !== null) {
    const key = match[1]!;
    if (Object.prototype.hasOwnProperty.call(ABN_TAG_LABELS, key)) {
      markers.push({
        key,
        start: match.index,
        valueStart: match.index + match[0].length,
      });
    }
    match = tokenRegex.exec(trimmed);
  }

  if (markers.length < 2) {
    return null;
  }

  const tags: ParsedRemittanceTag[] = [];
  for (let i = 0; i < markers.length; i += 1) {
    const current = markers[i]!;
    const next = markers[i + 1];
    const rawVal = trimmed
      .slice(current.valueStart, next ? next.start : trimmed.length)
      .replace(/\/+$/, '')
      .trim();
    if (rawVal.length > 0) {
      tags.push(
        Object.freeze({
          key: current.key,
          label: ABN_TAG_LABELS[current.key]!,
          value: rawVal,
          dialect: 'abn-amro',
        }),
      );
    }
  }

  if (tags.length === 0) {
    return null;
  }

  const remi = tags.find((t) => t.key === 'REMI')?.value;
  const trtp = tags.find((t) => t.key === 'TRTP')?.value;
  return Object.freeze({
    dialect: 'abn-amro',
    tags: Object.freeze(tags),
    cleanSummary: remi ?? trtp,
  });
}

const EMPTY_PARSED_TAGS: ParsedRemittanceTags = Object.freeze({
  dialect: 'none',
  tags: Object.freeze([]),
});

/**
 * Non-destructively detects and extracts German DK SEPA tags (`EREF+`, `SVWZ+`, etc.)
 * and Dutch ABN AMRO slash-delimited metadata (`/TRTP/.../IBAN/.../NAME/.../REMI/...`).
 */
export function parseRemittanceTags(lines: readonly string[]): ParsedRemittanceTags {
  const joined = lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join(' ');

  if (!joined) {
    return EMPTY_PARSED_TAGS;
  }

  const abn = parseAbnAmroTags(joined);
  if (abn) {
    return abn;
  }

  const dk = parseGermanDkTags(joined);
  if (dk) {
    return dk;
  }

  return EMPTY_PARSED_TAGS;
}
