import { describe, expect, it } from 'vitest';
import {
  CAMT_VIEWER_TAGS_NS,
  buildTaggedCamt053Xml,
  buildTaggedExportFileName,
  extractPdfDisplayName,
  sanitizeExternalPdfUrl,
} from './embeddedTags';
import { parseCamt053Buffer, parseCamt053Xml } from './parser';
import v08MultiYearXml from '../../../tests/fixtures/camt053/camt053-v08-multi-year.xml?raw';
import v02BasicXml from '../../../tests/fixtures/camt053/camt053-v02-basic.xml?raw';

function toArrayBuffer(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

describe('embedded CAMT.053 XML tag export & import', () => {
  it('round-trips tags and assignments via ISO 20022 SplmtryData without altering entries, balances, or fingerprints', () => {
    const origBuffer = toArrayBuffer(v08MultiYearXml);
    const origDoc = parseCamt053Buffer(origBuffer, 'statement-2026.xml', 'file-a');
    const stmt = origDoc.statements[0]!;
    const entry0 = stmt.entries[0]!;
    const entry2 = stmt.entries[2]!;

    const exportedXml = buildTaggedCamt053Xml({
      originalBuffer: origBuffer,
      document: origDoc,
      tags: [
        { id: 'vat', name: 'VAT & Tax <21%>', color: 'amber' },
        { id: 'office', name: 'Büro / Café', color: 'emerald' },
        { id: 'unused', name: 'Unused Taxonomy', color: 'violet' },
      ],
      assignmentsByFingerprint: {
        [entry0.fingerprint]: ['vat', 'office'],
        [entry2.fingerprint]: ['vat'],
        // Assignment belonging to another unrelated file MUST NOT leak into this export
        fp_unrelated_other_file: ['office'],
      },
    });

    expect(exportedXml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(exportedXml).toContain('<SplmtryData');
    expect(exportedXml).toContain(CAMT_VIEWER_TAGS_NS);
    expect(exportedXml).not.toContain('fp_unrelated_other_file');

    const reloaded = parseCamt053Xml(
      exportedXml,
      'statement-2026-tagged.xml',
      'UTF-8',
      [],
      'file-b',
    );
    expect(reloaded.warnings).toHaveLength(0);
    expect(reloaded.schemaVersion).toBe('camt.053.001.08');
    expect(reloaded.statements[0]!.entries).toHaveLength(stmt.entries.length);
    expect(reloaded.statements[0]!.reconciliation.status).toBe(stmt.reconciliation.status);

    // Every fingerprint remains identical after export
    for (let i = 0; i < stmt.entries.length; i += 1) {
      expect(reloaded.statements[0]!.entries[i]!.fingerprint).toBe(stmt.entries[i]!.fingerprint);
    }

    expect(reloaded.embeddedTags).toBeDefined();
    expect(reloaded.embeddedTags!.tags).toEqual([
      { id: 'vat', name: 'VAT & Tax <21%>', color: 'amber' },
      { id: 'office', name: 'Büro / Café', color: 'emerald' },
      { id: 'unused', name: 'Unused Taxonomy', color: 'violet' },
    ]);
    expect(reloaded.embeddedTags!.assignments).toEqual([
      {
        fingerprint: entry0.fingerprint,
        stmtIndex: 0,
        ntryIndex: 0,
        tagIds: ['office', 'vat'],
      },
      {
        fingerprint: entry2.fingerprint,
        stmtIndex: 0,
        ntryIndex: 2,
        tagIds: ['vat'],
      },
    ]);
  });

  it('replaces prior CamtViewerTags SplmtryData idempotently on re-export', () => {
    const origBuffer = toArrayBuffer(v02BasicXml);
    const doc1 = parseCamt053Buffer(origBuffer, 'v02.xml', 'f1');
    const entry0 = doc1.statements[0]!.entries[0]!;

    const firstExport = buildTaggedCamt053Xml({
      originalBuffer: origBuffer,
      document: doc1,
      tags: [{ id: 'old', name: 'Old Tag', color: 'blue' }],
      assignmentsByFingerprint: { [entry0.fingerprint]: ['old'] },
    });

    const buf2 = toArrayBuffer(firstExport);
    const doc2 = parseCamt053Buffer(buf2, 'v02-tagged.xml', 'f2');

    const secondExport = buildTaggedCamt053Xml({
      originalBuffer: buf2,
      document: doc2,
      tags: [{ id: 'new', name: 'New Tag', color: 'rose' }],
      assignmentsByFingerprint: { [entry0.fingerprint]: ['new'] },
    });

    // Only one SplmtryData block should exist
    const matches = secondExport.match(/<SplmtryData\b/g) ?? [];
    expect(matches).toHaveLength(1);

    const reloaded = parseCamt053Xml(secondExport, 'v02-tagged.xml');
    expect(reloaded.embeddedTags!.tags).toEqual([{ id: 'new', name: 'New Tag', color: 'rose' }]);
    expect(reloaded.embeddedTags!.assignments).toEqual([
      { fingerprint: entry0.fingerprint, stmtIndex: 0, ntryIndex: 0, tagIds: ['new'] },
    ]);
  });

  it('builds clean export filenames without doubling -tagged suffix', () => {
    expect(buildTaggedExportFileName('bank-2026.xml')).toBe('bank-2026-tagged.xml');
    expect(buildTaggedExportFileName('bank-2026-tagged.xml')).toBe('bank-2026-tagged.xml');
    expect(buildTaggedExportFileName('statement')).toBe('statement-tagged.xml');
  });

  it('validates external PDF URLs strictly and extracts readable display names', () => {
    const sampleUrl =
      'https://www.mijnvveportaal.nl/docs/Park%20070%20A9/Facturen/2025/BOUW%20INTRESD.pdf';
    expect(sanitizeExternalPdfUrl(`  ${sampleUrl}  `)).toBe(sampleUrl);
    expect(sanitizeExternalPdfUrl('http://intranet.local/doc.pdf')).toBe(
      'http://intranet.local/doc.pdf',
    );
    expect(sanitizeExternalPdfUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeExternalPdfUrl('data:application/pdf;base64,JVBERi0=')).toBeUndefined();
    expect(sanitizeExternalPdfUrl('file:///C:/secret.pdf')).toBeUndefined();
    expect(sanitizeExternalPdfUrl('not-a-url')).toBeUndefined();
    expect(extractPdfDisplayName(sampleUrl)).toBe('BOUW INTRESD.pdf');
  });

  it('round-trips external pdfUrl links on both tagged and tag-free entries while stripping unsafe URLs', () => {
    const origBuffer = toArrayBuffer(v08MultiYearXml);
    const origDoc = parseCamt053Buffer(origBuffer, 'statement-2026.xml', 'file-a');
    const stmt = origDoc.statements[0]!;
    const entry0 = stmt.entries[0]!;
    const entry1 = stmt.entries[1]!;
    const testPdfUrl =
      'https://www.mijnvveportaal.nl/docs/Park%20070%20A9/Facturen/2025/BOUW%20INTRESD.pdf';

    const exportedXml = buildTaggedCamt053Xml({
      originalBuffer: origBuffer,
      document: origDoc,
      tags: [{ id: 'invoice', name: 'Invoice', color: 'blue' }],
      assignmentsByFingerprint: {
        [entry0.fingerprint]: ['invoice'],
      },
      pdfLinksByFingerprint: {
        [entry0.fingerprint]: testPdfUrl,
        [entry1.fingerprint]: 'https://files.example.org/receipts/2026-01.pdf',
        fp_unsafe: 'javascript:alert(1)',
      },
    });

    const reloaded = parseCamt053Xml(exportedXml, 'statement-2026-tagged.xml');
    expect(reloaded.warnings).toHaveLength(0);
    expect(reloaded.statements[0]!.reconciliation.status).toBe('matched');
    expect(reloaded.embeddedTags?.assignments).toEqual([
      {
        fingerprint: entry0.fingerprint,
        stmtIndex: 0,
        ntryIndex: 0,
        tagIds: ['invoice'],
        pdfUrl: testPdfUrl,
      },
      {
        fingerprint: entry1.fingerprint,
        stmtIndex: 0,
        ntryIndex: 1,
        tagIds: [],
        pdfUrl: 'https://files.example.org/receipts/2026-01.pdf',
      },
    ]);

    // Unsafe protocol injected directly into XML must be ignored on parse
    const tamperedXml = exportedXml.replace(testPdfUrl, 'javascript:alert(1)');
    const tamperedReload = parseCamt053Xml(tamperedXml, 'tampered.xml');
    const entry0Reload = tamperedReload.embeddedTags?.assignments.find(
      (a) => a.fingerprint === entry0.fingerprint,
    );
    expect(entry0Reload?.pdfUrl).toBeUndefined();
  });
});
