import type { CamtAccount, CamtEntry } from './types';

const FNV64_OFFSET_A = 0xcbf29ce484222325n;
const FNV64_OFFSET_B = 0x84222325cbf29ce4n;
const FNV64_PRIME = 0x100000001b3n;
const MASK_64 = 0xffffffffffffffffn;

function normalizeToken(value?: string): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeIdToken(value?: string): string {
  return (value ?? '').replace(/\s+/g, '').toUpperCase();
}

/**
 * Computes a deterministic 128-bit hex hash (two independent 64-bit FNV-1a lanes)
 * from a canonical string so zero PII is exposed in localStorage keys.
 */
export function hashFingerprintString(input: string): string {
  let hA = FNV64_OFFSET_A;
  let hB = FNV64_OFFSET_B;
  for (let i = 0; i < input.length; i += 1) {
    const code = BigInt(input.charCodeAt(i));
    hA ^= code;
    hA = (hA * FNV64_PRIME) & MASK_64;

    hB ^= code + BigInt((i + 1) * 31);
    hB = (hB * FNV64_PRIME) & MASK_64;
  }
  return `fp_${hA.toString(16).padStart(16, '0')}${hB.toString(16).padStart(16, '0')}`;
}

export function buildAccountFingerprintKey(account: CamtAccount, statementId: string): string {
  if (account.iban) return `iban:${normalizeIdToken(account.iban)}`;
  if (account.otherId) return `othr:${normalizeIdToken(account.otherId)}`;
  return `stmt:${normalizeToken(statementId)}`;
}

function buildFallbackCanonicalKey(accountKey: string, entry: CamtEntry): string {
  const counterpartyKey =
    normalizeIdToken(entry.counterparty?.iban) ||
    normalizeIdToken(entry.counterparty?.otherAccountId) ||
    normalizeToken(entry.counterparty?.name).toLowerCase();

  return [
    'v1',
    'tuple',
    accountKey,
    normalizeToken(entry.bookingDate),
    normalizeToken(entry.valueDate),
    entry.creditDebit,
    entry.isReversal ? 'R' : 'N',
    entry.status,
    entry.amount.minorUnits.toString(),
    String(entry.amount.scale),
    entry.amount.currency.toUpperCase(),
    normalizeToken(entry.entryRef),
    normalizeToken(entry.endToEndId),
    normalizeToken(entry.uetr),
    normalizeToken(entry.structuredRef),
    counterpartyKey,
    normalizeToken(entry.primaryRemittance).toLowerCase(),
    String(entry.batch?.numberOfTxs ?? entry.txDetails.length),
  ].join('|');
}

/**
 * Assigns deterministic, zero-PII `fingerprint` strings to every entry in a statement.
 *
 * Strategy:
 * 1. If `acctSvcrRef` is present and unique within the statement, key by `(accountKey, acctSvcrRef)`
 *    so bank-assigned unique references match across overlapping statement exports.
 * 2. Otherwise key by the canonical financial tuple plus a per-statement occurrence index so
 *    identical same-day entries receive distinct, stable fingerprints.
 */
export function assignEntryFingerprints(
  account: CamtAccount,
  statementId: string,
  entries: readonly CamtEntry[],
): readonly CamtEntry[] {
  const accountKey = buildAccountFingerprintKey(account, statementId);

  const acctSvcrRefCounts = new Map<string, number>();
  for (const entry of entries) {
    const ref = normalizeToken(entry.acctSvcrRef);
    if (ref) {
      acctSvcrRefCounts.set(ref, (acctSvcrRefCounts.get(ref) ?? 0) + 1);
    }
  }

  const tupleOccurrences = new Map<string, number>();

  return Object.freeze(
    entries.map((entry) => {
      const ref = normalizeToken(entry.acctSvcrRef);
      let canonical: string;

      if (ref && acctSvcrRefCounts.get(ref) === 1) {
        canonical = `v1|asr|${accountKey}|${ref}`;
      } else {
        const base = buildFallbackCanonicalKey(accountKey, entry);
        const occ = tupleOccurrences.get(base) ?? 0;
        tupleOccurrences.set(base, occ + 1);
        canonical = `${base}#${occ}`;
      }

      const fingerprint = hashFingerprintString(canonical);
      if (entry.fingerprint === fingerprint) {
        return entry;
      }
      return Object.freeze({
        ...entry,
        fingerprint,
      });
    }),
  );
}
