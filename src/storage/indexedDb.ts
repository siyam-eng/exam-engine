export const APP_DB_NAME = 'exam-engine-db';
export const APP_DB_VERSION = 2;
export const HISTORY_STORE_NAME = 'history';
export const CUSTOM_EXAMS_STORE_NAME = 'custom_exams';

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

export function openAppDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const factory = getIndexedDBFactory();
    if (!factory) {
      reject(new Error('IndexedDB is not available in this browser environment.'));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = factory.open(APP_DB_NAME, APP_DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
        const historyStore = db.createObjectStore(HISTORY_STORE_NAME, {
          keyPath: 'id',
        });
        historyStore.createIndex('submittedAt', 'submittedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(CUSTOM_EXAMS_STORE_NAME)) {
        const customStore = db.createObjectStore(CUSTOM_EXAMS_STORE_NAME, {
          keyPath: 'id',
        });
        customStore.createIndex('addedAt', 'addedAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Failed to open IndexedDB database.'));
    };

    request.onblocked = () => {
      reject(new Error('IndexedDB open request was blocked.'));
    };
  });
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

export function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
