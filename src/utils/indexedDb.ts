const DB_NAME = 'camtviewer-v1';
const DB_VERSION = 1;
const STORE_NAME = 'files';

export interface StoredCamtFile {
  readonly id: string;
  readonly fileName: string;
  readonly loadedAt: string;
  readonly buffer: ArrayBuffer;
}

export interface CamtFileStorage {
  isAvailable(): boolean;
  list(): Promise<StoredCamtFile[]>;
  save(file: StoredCamtFile): Promise<void>;
  saveMany(files: readonly StoredCamtFile[]): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
  } catch {
    return false;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function runTransaction<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  if (!isIndexedDbAvailable()) {
    return undefined;
  }
  const db = await openDatabase();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      let reqResult: T | undefined;
      const req = fn(store);
      if (req) {
        req.onsuccess = () => {
          reqResult = req.result;
        };
      }
      tx.oncomplete = () => resolve(reqResult);
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
  } finally {
    db.close();
  }
}

export const indexedDbStorage: CamtFileStorage = {
  isAvailable: isIndexedDbAvailable,

  async list(): Promise<StoredCamtFile[]> {
    try {
      const records = await runTransaction<StoredCamtFile[]>('readonly', (store) => store.getAll());
      return records ?? [];
    } catch {
      return [];
    }
  },

  async save(file: StoredCamtFile): Promise<void> {
    try {
      await runTransaction('readwrite', (store) => {
        store.put({
          id: file.id,
          fileName: file.fileName,
          loadedAt: file.loadedAt,
          buffer: file.buffer,
        });
      });
    } catch {
      // Graceful no-op in restricted private-browsing contexts
    }
  },

  async saveMany(files: readonly StoredCamtFile[]): Promise<void> {
    if (files.length === 0) return;
    try {
      await runTransaction('readwrite', (store) => {
        for (const file of files) {
          store.put({
            id: file.id,
            fileName: file.fileName,
            loadedAt: file.loadedAt,
            buffer: file.buffer,
          });
        }
      });
    } catch {
      // Graceful no-op in restricted private-browsing contexts
    }
  },

  async remove(id: string): Promise<void> {
    try {
      await runTransaction('readwrite', (store) => {
        store.delete(id);
      });
    } catch {
      // Graceful no-op
    }
  },

  async clear(): Promise<void> {
    try {
      await runTransaction('readwrite', (store) => {
        store.clear();
      });
    } catch {
      // Graceful no-op
    }
  },
};
