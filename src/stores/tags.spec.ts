import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TAG_STORAGE_KEY, localStorageTagStorage, sanitizeTagSnapshot } from '@/utils/tagStorage';
import { parseCamt053Xml } from '@/domain/camt053';
import sampleMultiYearXml from '../../tests/fixtures/camt053/camt053-v08-multi-year.xml?raw';
import { setTagStorageForTesting, useTagsStore } from './tags';

describe('useTagsStore', () => {
  beforeEach(() => {
    localStorage.clear();
    setTagStorageForTesting(localStorageTagStorage);
    setActivePinia(createPinia());
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('creates, renames, recolors, deletes tags and persists to localStorage across store reloads', () => {
    const store = useTagsStore();
    const vat = store.createTag('VAT', 'amber')!;
    const hosting = store.createTag('Hosting')!;
    expect(vat.id).toBe('vat');
    expect(hosting.color).not.toBe('amber');

    // Case-insensitive duplicate returns existing tag
    expect(store.createTag('  vat ')?.id).toBe(vat.id);

    store.addTagsToEntries(['fp_1', 'fp_2'], [vat.id]);
    store.addTagsToEntries(['fp_1'], [hosting.id]);

    // Persisted raw JSON exists in localStorage
    const raw = localStorage.getItem(TAG_STORAGE_KEY);
    expect(raw).toBeTruthy();

    // Fresh Pinia instance restores saved tags & assignments
    setActivePinia(createPinia());
    const reloaded = useTagsStore();
    expect(reloaded.tagList.map((t) => t.name)).toEqual(['Hosting', 'VAT']);
    expect(reloaded.getEntryTagNames('fp_1')).toEqual(['Hosting', 'VAT']);
    expect(reloaded.getEntryTagNames('fp_2')).toEqual(['VAT']);

    expect(reloaded.renameTag(vat.id, 'VAT 21%')).toBe(true);
    expect(reloaded.renameTag(vat.id, 'hosting')).toBe(false); // collision blocked
    reloaded.recolorTag(hosting.id, 'rose');
    expect(reloaded.getTag(hosting.id)?.color).toBe('rose');

    reloaded.deleteTag(vat.id);
    expect(reloaded.getEntryTagNames('fp_2')).toEqual([]);
    expect(reloaded.getEntryTagNames('fp_1')).toEqual(['Hosting']);

    // Undo restores deleted tag and its assignments
    expect(reloaded.undo()).toBe(true);
    expect(reloaded.getEntryTagNames('fp_2')).toEqual(['VAT 21%']);
  });

  it('computes tri-state coverage and applies atomic add/remove with undo', () => {
    const store = useTagsStore();
    const tA = store.createTag('Alpha')!;
    const tB = store.createTag('Beta')!;
    const tC = store.createTag('Gamma')!;

    store.addTagsToEntries(['fp_1', 'fp_2'], [tA.id]);
    store.addTagsToEntries(['fp_1'], [tB.id]);

    const tri = store.computeTriState(['fp_1', 'fp_2']);
    expect(tri[tA.id]).toEqual({ state: 'all', count: 2, total: 2 });
    expect(tri[tB.id]).toEqual({ state: 'some', count: 1, total: 2 });
    expect(tri[tC.id]).toEqual({ state: 'none', count: 0, total: 2 });

    // Atomically add Beta + Gamma to both and remove Alpha from both
    const changed = store.applyTriStateChanges(['fp_1', 'fp_2'], {
      add: [tB.id, tC.id],
      remove: [tA.id],
    });
    expect(changed).toBe(2);
    expect(store.getEntryTagIds('fp_1')).toEqual([tB.id, tC.id].sort());
    expect(store.getEntryTagIds('fp_2')).toEqual([tB.id, tC.id].sort());
    expect(store.lastToast?.canUndo).toBe(true);

    // Single undo reverts both additions and removal atomically
    expect(store.undo()).toBe(true);
    expect(store.getEntryTagIds('fp_1')).toEqual([tA.id, tB.id].sort());
    expect(store.getEntryTagIds('fp_2')).toEqual([tA.id]);
  });

  it('filters records accurately in any, all, exclude, untagged, and tagged modes', () => {
    const store = useTagsStore();
    const vat = store.createTag('VAT')!;
    const office = store.createTag('Office')!;

    store.addTagsToEntries(['fp_both'], [vat.id, office.id]);
    store.addTagsToEntries(['fp_vat'], [vat.id]);

    // Untagged
    store.setFilterSpecial('untagged');
    expect(store.matchesFilter('fp_none')).toBe(true);
    expect(store.matchesFilter('fp_vat')).toBe(false);

    // Tagged
    store.setFilterSpecial('tagged');
    expect(store.matchesFilter('fp_none')).toBe(false);
    expect(store.matchesFilter('fp_vat')).toBe(true);

    // Match Any (OR)
    store.toggleFilterTag(vat.id);
    store.toggleFilterTag(office.id);
    store.setFilterMode('any');
    expect(store.matchesFilter('fp_both')).toBe(true);
    expect(store.matchesFilter('fp_vat')).toBe(true);
    expect(store.matchesFilter('fp_none')).toBe(false);

    // Match All (AND)
    store.setFilterMode('all');
    expect(store.matchesFilter('fp_both')).toBe(true);
    expect(store.matchesFilter('fp_vat')).toBe(false);

    // Exclude (NOT)
    store.setFilterMode('exclude');
    expect(store.matchesFilter('fp_both')).toBe(false);
    expect(store.matchesFilter('fp_vat')).toBe(false);
    expect(store.matchesFilter('fp_none')).toBe(true);

    store.clearTagFilter();
    expect(store.hasTagFilter).toBe(false);
    expect(store.matchesFilter('fp_none')).toBe(true);
  });

  it('sanitizes corrupt or dangling localStorage payloads safely', () => {
    const clean = sanitizeTagSnapshot({
      version: 1,
      tags: {
        ok: { id: 'ok', name: 'Valid', color: 'emerald', createdAt: '2026-01-01T00:00:00Z' },
        bad: { id: 'bad', name: '   ', color: 'nope' },
      },
      assignments: {
        fp_a: ['ok', 'dangling', 'ok'],
        fp_empty: ['dangling'],
      },
      pdfLinks: {
        fp_a: 'https://example.com/invoice.pdf',
        fp_xss: 'javascript:alert(1)',
      },
    });
    expect(Object.keys(clean.tags)).toEqual(['ok']);
    expect(clean.assignments).toEqual({ fp_a: ['ok'] });
    expect(clean.pdfLinks).toEqual({ fp_a: 'https://example.com/invoice.pdf' });
  });

  it('sets, persists, updates, removes, and undoes external PDF links per record', () => {
    const store = useTagsStore();
    const sampleUrl =
      'https://www.mijnvveportaal.nl/docs/Park%20070%20A9/Facturen/2025/BOUW%20INTRESD.pdf';

    expect(store.setPdfLink('fp_1', 'javascript:alert(1)')).toEqual({
      ok: false,
      error: 'Enter a valid http:// or https:// URL.',
    });
    expect(store.hasPdfLink('fp_1')).toBe(false);

    expect(store.setPdfLink('fp_1', sampleUrl)).toEqual({ ok: true, url: sampleUrl });
    expect(store.hasPdfLink('fp_1')).toBe(true);
    expect(store.getPdfLink('fp_1')).toBe(sampleUrl);

    expect(store.removePdfLink('fp_1')).toBe(true);
    expect(store.hasPdfLink('fp_1')).toBe(false);

    // Undo restores the removed link
    expect(store.undo()).toBe(true);
    expect(store.getPdfLink('fp_1')).toBe(sampleUrl);
  });

  it('merges embedded XML tags non-destructively with case-insensitive deduplication, index fallback, and Undo', () => {
    const store = useTagsStore();
    const existingVat = store.createTag('VAT', 'amber')!;
    const doc = parseCamt053Xml(sampleMultiYearXml, 'tagged.xml');
    const entry0 = doc.statements[0]!.entries[0]!;
    const entry1 = doc.statements[0]!.entries[1]!;

    store.addTagsToEntries([entry0.fingerprint], [existingVat.id]);

    const docWithBundle = Object.freeze({
      ...doc,
      embeddedTags: Object.freeze({
        version: 1 as const,
        tags: Object.freeze([
          { id: 'ext-vat', name: 'vat', color: 'rose' }, // collides case-insensitively with existing VAT
          { id: 'ext-rev', name: 'Reviewed', color: 'emerald' },
        ]),
        assignments: Object.freeze([
          { fingerprint: entry0.fingerprint, tagIds: ['ext-rev'] },
          // Deliberately mismatched fingerprint -> falls back to stmt=0, ntry=1
          {
            fingerprint: 'fp_stale_hash',
            stmtIndex: 0,
            ntryIndex: 1,
            tagIds: ['ext-vat', 'ext-rev'],
          },
        ]),
      }),
    });

    const summary = store.importEmbeddedTags(docWithBundle);
    expect(summary).toEqual({ tagsCreated: 1, recordsUpdated: 2, pdfLinksImported: 0 });
    expect(store.tagList.map((t) => t.name)).toEqual(['Reviewed', 'VAT']);
    expect(store.getEntryTagNames(entry0.fingerprint)).toEqual(['Reviewed', 'VAT']);
    expect(store.getEntryTagNames(entry1.fingerprint)).toEqual(['Reviewed', 'VAT']);

    // Single Undo reverts the entire import cleanly
    expect(store.undo()).toBe(true);
    expect(store.tagList.map((t) => t.name)).toEqual(['VAT']);
    expect(store.getEntryTagNames(entry0.fingerprint)).toEqual(['VAT']);
    expect(store.getEntryTagNames(entry1.fingerprint)).toEqual([]);
  });

  it('imports embedded XML PDF links (including on untagged records) and supports Undo', () => {
    const store = useTagsStore();
    const doc = parseCamt053Xml(sampleMultiYearXml, 'with-pdf.xml');
    const entry0 = doc.statements[0]!.entries[0]!;
    const testUrl =
      'https://www.mijnvveportaal.nl/docs/Park%20070%20A9/Facturen/2025/BOUW%20INTRESD.pdf';

    const docWithPdf = Object.freeze({
      ...doc,
      embeddedTags: Object.freeze({
        version: 1 as const,
        tags: Object.freeze([]),
        assignments: Object.freeze([
          {
            fingerprint: entry0.fingerprint,
            stmtIndex: 0,
            ntryIndex: 0,
            tagIds: Object.freeze([]),
            pdfUrl: testUrl,
          },
        ]),
      }),
    });

    expect(store.importEmbeddedTags(docWithPdf)).toEqual({
      tagsCreated: 0,
      recordsUpdated: 0,
      pdfLinksImported: 1,
    });
    expect(store.getPdfLink(entry0.fingerprint)).toBe(testUrl);

    expect(store.undo()).toBe(true);
    expect(store.getPdfLink(entry0.fingerprint)).toBeUndefined();
  });
});
