import { computed, ref, shallowRef } from 'vue';
import { defineStore } from 'pinia';
import {
  CamtParseError,
  buildTaggedCamt053Xml,
  buildTaggedExportFileName,
  parseCamt053Buffer,
  type CamtDocument,
  type CamtEntry,
  type CamtPagination,
  type CamtStatement,
  type ParseWarning,
} from '@/domain/camt053';
import { indexedDbStorage, type CamtFileStorage, type StoredCamtFile } from '@/utils/indexedDb';
import sampleFixtureXml from '../../tests/fixtures/camt053/camt053-v08-multi-year.xml?raw';
import { useTagsStore } from './tags';

const PERSIST_OPT_IN_KEY = 'camtviewer:persist-opt-in';

export interface LoadedCamtFile {
  readonly id: string;
  readonly fileName: string;
  readonly loadedAt: string;
  readonly buffer: ArrayBuffer;
  readonly document: CamtDocument;
}

export interface StatementOption {
  readonly fileId: string;
  readonly fileName: string;
  readonly schemaVersion: string;
  readonly pagination?: CamtPagination;
  readonly statement: CamtStatement;
}

export interface ParseErrorItem {
  readonly id: string;
  readonly fileName: string;
  readonly message: string;
  readonly code?: string;
}

export interface YearSummary {
  readonly year: string;
  readonly entryCount: number;
  readonly statementCount: number;
  readonly inActiveStatement: boolean;
}

let activeStorage: CamtFileStorage = indexedDbStorage;
let fileSeq = 0;

/** Test seam for injecting an in-memory storage double. */
export function setStatementsStorageForTesting(storage: CamtFileStorage): void {
  activeStorage = storage;
}

function nextFileId(): string {
  fileSeq += 1;
  return `file-${Date.now().toString(36)}-${fileSeq}`;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function readPersistOptInFlag(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PERSIST_OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistOptInFlag(enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (enabled) {
      localStorage.setItem(PERSIST_OPT_IN_KEY, '1');
    } else {
      localStorage.removeItem(PERSIST_OPT_IN_KEY);
    }
  } catch {
    // Ignore restricted storage errors
  }
}

function toStoredRecord(file: LoadedCamtFile): StoredCamtFile {
  return {
    id: file.id,
    fileName: file.fileName,
    loadedAt: file.loadedAt,
    buffer: file.buffer,
  };
}

export const useStatementsStore = defineStore('statements', () => {
  /** Immutable loaded files stored in shallowRef to avoid deep Vue Proxy wrapping on entries. */
  const files = shallowRef<readonly LoadedCamtFile[]>([]);
  const activeFileId = ref<string | null>(null);
  const activeStatementId = ref<string | null>(null);
  const selectedEntryId = ref<string | null>(null);
  const activeYear = ref<string | null>(null);
  const persistLocally = ref(false);
  const isParsing = ref(false);
  const parseErrors = ref<readonly ParseErrorItem[]>([]);
  const storageAvailable = computed(() => activeStorage.isAvailable());

  const allStatements = computed<readonly StatementOption[]>(() => {
    const out: StatementOption[] = [];
    for (const file of files.value) {
      for (const statement of file.document.statements) {
        out.push({
          fileId: file.id,
          fileName: file.fileName,
          schemaVersion: file.document.schemaVersion,
          pagination: file.document.groupHeader.pagination,
          statement,
        });
      }
    }
    return out;
  });

  const hasLoadedFiles = computed(() => files.value.length > 0);

  const activeFile = computed<LoadedCamtFile | undefined>(
    () => files.value.find((f) => f.id === activeFileId.value) ?? files.value[0],
  );

  const activeStatement = computed<CamtStatement | undefined>(() => {
    const file = activeFile.value;
    if (!file) return undefined;
    return (
      file.document.statements.find((s) => s.id === activeStatementId.value) ??
      file.document.statements[0]
    );
  });

  const activeDocumentWarnings = computed<readonly ParseWarning[]>(
    () => activeFile.value?.document.warnings ?? [],
  );

  const selectedEntry = computed<CamtEntry | undefined>(() => {
    if (!selectedEntryId.value || !activeStatement.value) return undefined;
    return activeStatement.value.entries.find((e) => e.id === selectedEntryId.value);
  });

  const availableYears = computed<readonly YearSummary[]>(() => {
    const yearStats = new Map<
      string,
      { entryCount: number; statementIds: Set<string>; inActiveStatement: boolean }
    >();
    const currentStmtId = activeStatement.value?.id;

    for (const opt of allStatements.value) {
      const stmt = opt.statement;
      const isCurrent = stmt.id === currentStmtId;
      for (const entry of stmt.entries) {
        const y = entry.bookingDate?.slice(0, 4);
        if (!y) continue;
        let bucket = yearStats.get(y);
        if (!bucket) {
          bucket = { entryCount: 0, statementIds: new Set(), inActiveStatement: false };
          yearStats.set(y, bucket);
        }
        bucket.entryCount += 1;
        bucket.statementIds.add(stmt.id);
        if (isCurrent) bucket.inActiveStatement = true;
      }

      // Include statement-level years when a statement has 0 dated entries
      for (const y of stmt.years) {
        let bucket = yearStats.get(y);
        if (!bucket) {
          bucket = { entryCount: 0, statementIds: new Set(), inActiveStatement: false };
          yearStats.set(y, bucket);
        }
        bucket.statementIds.add(stmt.id);
        if (isCurrent) bucket.inActiveStatement = true;
      }
    }

    return Array.from(yearStats.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([year, info]) => ({
        year,
        entryCount: info.entryCount,
        statementCount: info.statementIds.size,
        inActiveStatement: info.inActiveStatement,
      }));
  });

  async function ingestBuffers(
    items: readonly { id?: string; fileName: string; buffer: ArrayBuffer; loadedAt?: string }[],
    options: { persist?: boolean; selectFirstNew?: boolean; importTags?: boolean } = {},
  ): Promise<void> {
    const { persist = true, selectFirstNew = true, importTags = true } = options;
    if (items.length === 0) return;

    isParsing.value = true;
    const newlyLoaded: LoadedCamtFile[] = [];
    const nextErrors: ParseErrorItem[] = [];

    try {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]!;
        const id = item.id ?? nextFileId();
        try {
          const document = parseCamt053Buffer(item.buffer, item.fileName, id);
          newlyLoaded.push(
            Object.freeze({
              id,
              fileName: item.fileName,
              loadedAt: item.loadedAt ?? new Date().toISOString(),
              buffer: item.buffer,
              document,
            }),
          );
        } catch (err) {
          const isCamtErr = err instanceof CamtParseError;
          nextErrors.push({
            id: `err-${id}`,
            fileName: item.fileName,
            message: err instanceof Error ? err.message : `Failed to parse "${item.fileName}".`,
            code: isCamtErr ? err.code : undefined,
          });
        }

        if (items.length > 1 && i < items.length - 1) {
          await yieldToMainThread();
        }
      }

      if (nextErrors.length > 0) {
        parseErrors.value = [...parseErrors.value, ...nextErrors];
      }

      if (newlyLoaded.length > 0) {
        files.value = Object.freeze([...files.value, ...newlyLoaded]);
        if (selectFirstNew || !activeStatement.value) {
          const first = newlyLoaded[0]!;
          activeFileId.value = first.id;
          activeStatementId.value = first.document.statements[0]?.id ?? null;
          selectedEntryId.value = null;
          activeYear.value = null;
        }

        if (importTags) {
          const tagsStore = useTagsStore();
          for (const loaded of newlyLoaded) {
            if (loaded.document.embeddedTags) {
              tagsStore.importEmbeddedTags(loaded.document);
            }
          }
        }

        // Invariant (ADR-0004): write to IndexedDB ONLY when explicitly opted in.
        if (persist && persistLocally.value) {
          await activeStorage.saveMany(newlyLoaded.map(toStoredRecord));
        }
      }
    } finally {
      isParsing.value = false;
    }
  }

  async function loadFiles(inputFiles: readonly File[] | FileList): Promise<void> {
    const fileArray = Array.from(inputFiles);
    if (fileArray.length === 0) return;

    const prepared: Array<{ fileName: string; buffer: ArrayBuffer }> = [];
    for (const file of fileArray) {
      const buffer = await file.arrayBuffer();
      prepared.push({ fileName: file.name, buffer });
    }
    await ingestBuffers(prepared, { persist: true, selectFirstNew: true });
  }

  async function loadSampleFixture(): Promise<void> {
    const encoded = new TextEncoder().encode(sampleFixtureXml);
    const buffer = encoded.buffer.slice(
      encoded.byteOffset,
      encoded.byteOffset + encoded.byteLength,
    );
    await ingestBuffers([{ fileName: 'camt053-v08-multi-year.xml', buffer }], {
      persist: true,
      selectFirstNew: true,
    });
  }

  function selectStatement(fileId: string, statementId: string): void {
    activeFileId.value = fileId;
    activeStatementId.value = statementId;
    selectedEntryId.value = null;
    activeYear.value = null;
  }

  function selectYear(year: string | null): void {
    if (year === null) {
      activeYear.value = null;
      return;
    }
    const current = activeStatement.value;
    if (current && current.years.includes(year)) {
      activeYear.value = year;
      selectedEntryId.value = null;
      return;
    }
    // Cross-statement jump: find first statement spanning this year
    const target = allStatements.value.find((opt) => opt.statement.years.includes(year));
    if (target) {
      activeFileId.value = target.fileId;
      activeStatementId.value = target.statement.id;
      activeYear.value = year;
      selectedEntryId.value = null;
    }
  }

  function selectEntry(entryId: string | null): void {
    selectedEntryId.value = entryId;
  }

  async function setPersistLocally(enabled: boolean): Promise<void> {
    if (enabled) {
      if (files.value.length > 0) {
        await activeStorage.saveMany(files.value.map(toStoredRecord));
      }
      writePersistOptInFlag(true);
      persistLocally.value = true;
    } else {
      await activeStorage.clear();
      writePersistOptInFlag(false);
      persistLocally.value = false;
    }
  }

  async function restoreFromIndexedDb(): Promise<void> {
    if (!readPersistOptInFlag()) {
      persistLocally.value = false;
      return;
    }
    persistLocally.value = true;
    const stored = await activeStorage.list();
    if (stored.length === 0) return;

    await ingestBuffers(stored, { persist: false, selectFirstNew: true, importTags: false });
  }

  function buildActiveTaggedXml(): { fileName: string; xml: string } | null {
    const file = activeFile.value;
    if (!file) return null;
    const tagsStore = useTagsStore();
    const xml = buildTaggedCamt053Xml({
      originalBuffer: file.buffer,
      document: file.document,
      tags: tagsStore.tagList.map((t) => ({ id: t.id, name: t.name, color: t.color })),
      assignmentsByFingerprint: tagsStore.assignments,
      pdfLinksByFingerprint: tagsStore.pdfLinks,
    });
    return {
      fileName: buildTaggedExportFileName(file.fileName),
      xml,
    };
  }

  async function removeFile(fileId: string): Promise<void> {
    const remaining = files.value.filter((f) => f.id !== fileId);
    files.value = Object.freeze(remaining);

    if (activeFileId.value === fileId) {
      const next = remaining[0];
      activeFileId.value = next?.id ?? null;
      activeStatementId.value = next?.document.statements[0]?.id ?? null;
      selectedEntryId.value = null;
      activeYear.value = null;
    }

    if (persistLocally.value) {
      await activeStorage.remove(fileId);
    }
  }

  async function clearSession(): Promise<void> {
    files.value = Object.freeze([]);
    activeFileId.value = null;
    activeStatementId.value = null;
    selectedEntryId.value = null;
    activeYear.value = null;
    parseErrors.value = [];
    persistLocally.value = false;
    writePersistOptInFlag(false);
    await activeStorage.clear();
  }

  function dismissErrors(): void {
    parseErrors.value = [];
  }

  return {
    files,
    activeFileId,
    activeStatementId,
    selectedEntryId,
    activeYear,
    persistLocally,
    isParsing,
    parseErrors,
    storageAvailable,
    allStatements,
    hasLoadedFiles,
    activeFile,
    activeStatement,
    activeDocumentWarnings,
    selectedEntry,
    availableYears,
    loadFiles,
    loadSampleFixture,
    selectStatement,
    selectYear,
    selectEntry,
    setPersistLocally,
    restoreFromIndexedDb,
    buildActiveTaggedXml,
    removeFile,
    clearSession,
    dismissErrors,
  };
});
