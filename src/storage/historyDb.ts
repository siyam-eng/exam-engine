import type { HistoryEntry } from '../domain/types';
import {
  APP_DB_NAME,
  APP_DB_VERSION,
  HISTORY_STORE_NAME,
  formatError,
  openAppDb,
  requestToPromise,
  waitForTransaction,
} from './indexedDb';

export const HISTORY_DB_NAME = APP_DB_NAME;
export { HISTORY_STORE_NAME };
export const HISTORY_DB_VERSION = APP_DB_VERSION;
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

function sortNewestFirst(entries: HistoryEntry[]): HistoryEntry[] {
  return [...entries].sort((a, b) => {
    if (b.submittedAt !== a.submittedAt) {
      return b.submittedAt - a.submittedAt;
    }
    return b.id.localeCompare(a.id);
  });
}

export async function listHistory(): Promise<HistoryListResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAppDb();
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
    db = await openAppDb();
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
    db = await openAppDb();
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
    db = await openAppDb();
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
    db = await openAppDb();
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
