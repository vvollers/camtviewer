import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CamtFileStorage, StoredCamtFile } from '@/utils/indexedDb';
import { setStatementsStorageForTesting, useStatementsStore } from './statements';
import { useTagsStore } from './tags';

import v02Basic from '../../tests/fixtures/camt053/camt053-v02-basic.xml?raw';
import v02Multi from '../../tests/fixtures/camt053/camt053-v02-multi-stmt-mismatch.xml?raw';

interface MemoryStorageDouble {
  records: Map<string, StoredCamtFile>;
  storage: CamtFileStorage;
}

function createMemoryStorage(): MemoryStorageDouble {
  const records = new Map<string, StoredCamtFile>();
  const storage: CamtFileStorage = {
    isAvailable: () => true,
    list: vi.fn(async () => Array.from(records.values())),
    save: vi.fn(async (file) => {
      records.set(file.id, file);
    }),
    saveMany: vi.fn(async (items) => {
      for (const item of items) records.set(item.id, item);
    }),
    remove: vi.fn(async (id) => {
      records.delete(id);
    }),
    clear: vi.fn(async () => {
      records.clear();
    }),
  };
  return { records, storage };
}

function makeXmlFile(content: string, name: string): File {
  const bytes = new TextEncoder().encode(content);
  const file = new File([bytes], name, { type: 'application/xml' });
  // Ensure arrayBuffer() works reliably in jsdom
  if (typeof file.arrayBuffer !== 'function') {
    Object.defineProperty(file, 'arrayBuffer', {
      value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });
  }
  return file;
}

describe('useStatementsStore', () => {
  let mem: MemoryStorageDouble;

  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    mem = createMemoryStorage();
    setStatementsStorageForTesting(mem.storage);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('defaults to memory-only (zero IndexedDB writes) and loads multiple files cleanly', async () => {
    const store = useStatementsStore();
    expect(store.persistLocally).toBe(false);
    expect(store.hasLoadedFiles).toBe(false);

    await store.loadFiles([makeXmlFile(v02Basic, 'basic.xml'), makeXmlFile(v02Multi, 'multi.xml')]);

    expect(store.files).toHaveLength(2);
    expect(store.allStatements).toHaveLength(3);
    expect(store.activeStatement?.statementId).toBe('STMT-2026-12-01-A');
    expect(mem.storage.saveMany).not.toHaveBeenCalled();
    expect(mem.records.size).toBe(0);

    // Switch statement inside multi-stmt file
    const mismatchOpt = store.allStatements.find(
      (s) => s.statement.statementId === 'STMT-EUR-MISMATCH',
    )!;
    store.selectStatement(mismatchOpt.fileId, mismatchOpt.statement.id);
    expect(store.activeStatement?.reconciliation.status).toBe('mismatch');
  });

  it('persists only when opted in, restores on boot, and atomically wipes on toggle-off or clearSession', async () => {
    const store = useStatementsStore();
    await store.loadSampleFixture();
    expect(store.files).toHaveLength(1);
    expect(mem.records.size).toBe(0);

    // Toggle opt-in ON -> writes existing buffer
    await store.setPersistLocally(true);
    expect(store.persistLocally).toBe(true);
    expect(mem.records.size).toBe(1);

    // Simulate reload in a fresh Pinia instance
    setActivePinia(createPinia());
    const reloaded = useStatementsStore();
    await reloaded.restoreFromIndexedDb();
    expect(reloaded.persistLocally).toBe(true);
    expect(reloaded.files).toHaveLength(1);
    expect(reloaded.availableYears.map((y) => y.year)).toEqual(['2026', '2025', '2024']);

    // Toggle opt-in OFF -> immediately wipes IndexedDB while keeping memory
    await reloaded.setPersistLocally(false);
    expect(mem.records.size).toBe(0);
    expect(reloaded.files).toHaveLength(1);

    // Re-enable then clearSession -> wipes both memory and IndexedDB atomically
    await reloaded.setPersistLocally(true);
    expect(mem.records.size).toBe(1);
    await reloaded.clearSession();
    expect(reloaded.files).toHaveLength(0);
    expect(reloaded.persistLocally).toBe(false);
    expect(mem.records.size).toBe(0);
  });

  it('supports year selection across active statement and cross-statement jumps, plus error handling', async () => {
    const store = useStatementsStore();
    await store.loadSampleFixture();
    store.selectYear('2025');
    expect(store.activeYear).toBe('2025');
    store.selectYear(null);
    expect(store.activeYear).toBeNull();

    // Load an invalid XML file alongside valid state
    await store.loadFiles([makeXmlFile('<broken', 'corrupt.xml')]);
    expect(store.parseErrors).toHaveLength(1);
    expect(store.parseErrors[0]?.fileName).toBe('corrupt.xml');
    store.dismissErrors();
    expect(store.parseErrors).toHaveLength(0);

    const firstEntryId = store.activeStatement!.entries[0]!.id;
    store.selectEntry(firstEntryId);
    expect(store.selectedEntry?.id).toBe(firstEntryId);

    const fileId = store.files[0]!.id;
    await store.removeFile(fileId);
    expect(store.hasLoadedFiles).toBe(false);
  });

  it('exports active CAMT XML with embedded tags and automatically restores tags when uploaded into a clean session', async () => {
    const statementsStore = useStatementsStore();
    const tagsStore = useTagsStore();

    await statementsStore.loadSampleFixture();
    const entry0 = statementsStore.activeStatement!.entries[0]!;
    const vat = tagsStore.createTag('VAT', 'amber')!;
    const office = tagsStore.createTag('Office', 'emerald')!;
    tagsStore.addTagsToEntries([entry0.fingerprint], [vat.id, office.id]);

    const exported = statementsStore.buildActiveTaggedXml();
    expect(exported).not.toBeNull();
    expect(exported!.fileName).toBe('camt053-v08-multi-year-tagged.xml');
    expect(exported!.xml).toContain('urn:camtviewer:tags:v1');

    // Wipe session and local tags completely (simulating a fresh browser)
    await statementsStore.clearSession();
    tagsStore.clearAllTags();
    localStorage.clear();
    expect(tagsStore.tagList).toHaveLength(0);

    // Upload the exported tagged XML file
    await statementsStore.loadFiles([makeXmlFile(exported!.xml, exported!.fileName)]);
    expect(statementsStore.activeStatement).toBeDefined();
    expect(tagsStore.tagList.map((t) => t.name)).toEqual(['Office', 'VAT']);
    expect(tagsStore.getEntryTagNames(entry0.fingerprint)).toEqual(['Office', 'VAT']);
  });
});
