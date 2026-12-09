import type { HistoryEntry } from '../domain/types';

export const HISTORY_DB_NAME = 'exam-engine-db';
export const HISTORY_STORE_NAME = 'history';
export const HISTORY_DB_VERSION = 1;
export const MAX_HISTORY_ENTRIES = 15;

export interface HistoryListResult {
  entries: HistoryEntry[];
  available: boolean;
  error?: string;
}

export interface HistoryItemResult {
  entry: HistoryEntry | null;
  available: boolean;
  error?: string;
}

export interface HistoryMutationResult {
  ok: boolean;
  available: boolean;
  evictedIds?: string[];
  error?: string;
}

function getIndexedDBFactory(): IDBFactory | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
    return null;
  } catch {
    return null;
  }
}

function openHistoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const factory = getIndexedDBFactory();
    if (!factory) {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = factory.open(HISTORY_DB_NAME, HISTORY_DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
        const store = db.createObjectStore(HISTORY_STORE_NAME, { keyPath: 'id' });
        store.createIndex('submittedAt', 'submittedAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Failed to open IndexedDB history store.'));
    };

    request.onblocked = () => {
      reject(new Error('IndexedDB open request was blocked.'));
    };
  });
}

function sortNewestFirst(entries: HistoryEntry[]): HistoryEntry[] {
  return [...entries].sort((a, b) => {
    if (b.submittedAt !== a.submittedAt) {
      return b.submittedAt - a.submittedAt;
    }
    return b.id.localeCompare(a.id);
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function listHistory(): Promise<HistoryListResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openHistoryDb();
    const tx = db.transaction(HISTORY_STORE_NAME, 'readonly');
    const store = tx.objectStore(HISTORY_STORE_NAME);
    const rawEntries = (await requestToPromise(store.getAll())) as HistoryEntry[];
    await waitForTransaction(tx);
    return {
      entries: sortNewestFirst(rawEntries),
      available: true,
    };
  } catch (error) {
    return {
      entries: [],
      available: false,
      error: formatError(error),
    };
  } finally {
    db?.close();
  }
}

export async function getHistoryEntry(id: string): Promise<HistoryItemResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openHistoryDb();
    const tx = db.transaction(HISTORY_STORE_NAME, 'readonly');
    const store = tx.objectStore(HISTORY_STORE_NAME);
    const found = (await requestToPromise(store.get(id))) as HistoryEntry | undefined;
    await waitForTransaction(tx);
    return {
      entry: found ?? null,
      available: true,
    };
  } catch (error) {
    return {
      entry: null,
      available: false,
      error: formatError(error),
    };
  } finally {
    db?.close();
  }
}

export async function saveHistoryEntry(
  entry: HistoryEntry,
): Promise<HistoryMutationResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openHistoryDb();
    const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(HISTORY_STORE_NAME);

    await requestToPromise(store.put(entry));
    const allEntries = (await requestToPromise(store.getAll())) as HistoryEntry[];
    const sorted = sortNewestFirst(allEntries);

    const evictedIds: string[] = [];
    if (sorted.length > MAX_HISTORY_ENTRIES) {
      const toEvict = sorted.slice(MAX_HISTORY_ENTRIES);
      for (const oldEntry of toEvict) {
        await requestToPromise(store.delete(oldEntry.id));
        evictedIds.push(oldEntry.id);
      }
    }

    await waitForTransaction(tx);
    return {
      ok: true,
      available: true,
      evictedIds,
    };
  } catch (error) {
    return {
      ok: false,
      available: false,
      error: formatError(error),
    };
  } finally {
    db?.close();
  }
}

export async function deleteHistoryEntry(id: string): Promise<HistoryMutationResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openHistoryDb();
    const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(HISTORY_STORE_NAME);
    await requestToPromise(store.delete(id));
    await waitForTransaction(tx);
    return {
      ok: true,
      available: true,
    };
  } catch (error) {
    return {
      ok: false,
      available: false,
      error: formatError(error),
    };
  } finally {
    db?.close();
  }
}

export async function clearHistory(): Promise<HistoryMutationResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openHistoryDb();
    const tx = db.transaction(HISTORY_STORE_NAME, 'readwrite');
    const store = tx.objectStore(HISTORY_STORE_NAME);
    await requestToPromise(store.clear());
    await waitForTransaction(tx);
    return {
      ok: true,
      available: true,
    };
  } catch (error) {
    return {
      ok: false,
      available: false,
      error: formatError(error),
    };
  } finally {
    db?.close();
  }
}
