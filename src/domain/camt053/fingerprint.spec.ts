import { describe, expect, it } from 'vitest';
import { parseCamt053Xml } from './parser';
import { assignEntryFingerprints, hashFingerprintString } from './fingerprint';
import sampleMultiYearXml from '../../../tests/fixtures/camt053/camt053-v08-multi-year.xml?raw';

describe('entry fingerprinting', () => {
  it('produces identical deterministic fingerprints across independent uploads with different fileIdPrefix', () => {
    const docA = parseCamt053Xml(sampleMultiYearXml, 'export-a.xml', 'UTF-8', [], 'file-aaa-1');
    const docB = parseCamt053Xml(sampleMultiYearXml, 'export-b.xml', 'UTF-8', [], 'file-zzz-999');

    const entriesA = docA.statements[0]!.entries;
    const entriesB = docB.statements[0]!.entries;
    expect(entriesA.length).toBeGreaterThan(0);
    expect(entriesA.length).toBe(entriesB.length);

    for (let i = 0; i < entriesA.length; i += 1) {
      expect(entriesA[i]!.id).not.toBe(entriesB[i]!.id);
      expect(entriesA[i]!.fingerprint).toBe(entriesB[i]!.fingerprint);
      expect(entriesA[i]!.fingerprint).toMatch(/^fp_[0-9a-f]{32}$/);
    }
  });

  it('contains zero PII in the resulting fingerprint hash', () => {
    const doc = parseCamt053Xml(sampleMultiYearXml, 'sample.xml');
    const stmt = doc.statements[0]!;
    for (const entry of stmt.entries) {
      expect(entry.fingerprint).toMatch(/^fp_[0-9a-f]{32}$/);
      expect(entry.fingerprint).not.toContain('NL91');
      if (entry.counterparty?.name) {
        expect(entry.fingerprint).not.toContain(entry.counterparty.name);
      }
    }
  });

  it('disambiguates identical same-day entries without unique AcctSvcrRef via occurrence index', () => {
    const doc = parseCamt053Xml(sampleMultiYearXml, 'sample.xml');
    const stmt = doc.statements[0]!;
    const baseEntry = stmt.entries[0]!;
    const dupA = Object.freeze({ ...baseEntry, id: 'dup-0', acctSvcrRef: undefined });
    const dupB = Object.freeze({ ...baseEntry, id: 'dup-1', acctSvcrRef: undefined });

    const assigned = assignEntryFingerprints(stmt.account, stmt.statementId, [dupA, dupB]);
    expect(assigned[0]!.fingerprint).not.toBe(assigned[1]!.fingerprint);

    // Repeating the same pair produces the exact same fingerprints
    const assignedAgain = assignEntryFingerprints(stmt.account, stmt.statementId, [dupA, dupB]);
    expect(assignedAgain[0]!.fingerprint).toBe(assigned[0]!.fingerprint);
    expect(assignedAgain[1]!.fingerprint).toBe(assigned[1]!.fingerprint);
  });

  it('falls back to tuple hashing when banks reuse duplicate AcctSvcrRef values', () => {
    const doc = parseCamt053Xml(sampleMultiYearXml, 'sample.xml');
    const stmt = doc.statements[0]!;
    const first = stmt.entries[0]!;
    const second = stmt.entries[1]!;

    const dupRefEntries = [
      Object.freeze({ ...first, acctSvcrRef: 'SHARED-REF-001' }),
      Object.freeze({ ...second, acctSvcrRef: 'SHARED-REF-001' }),
    ];

    const assigned = assignEntryFingerprints(stmt.account, stmt.statementId, dupRefEntries);
    expect(assigned[0]!.fingerprint).not.toBe(assigned[1]!.fingerprint);
  });

  it('produces distinct hashes for subtly different canonical inputs', () => {
    expect(hashFingerprintString('a')).not.toBe(hashFingerprintString('b'));
    expect(hashFingerprintString('abc')).toBe(hashFingerprintString('abc'));
  });
});
