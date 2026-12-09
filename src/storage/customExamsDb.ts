import type { SavedCustomExam } from '../domain/types';
import {
  CUSTOM_EXAMS_STORE_NAME,
  formatError,
  openAppDb,
  requestToPromise,
  waitForTransaction,
} from './indexedDb';

export { CUSTOM_EXAMS_STORE_NAME };

export interface CustomExamListResult {
  exams: SavedCustomExam[];
  available: boolean;
  error?: string;
}

export interface CustomExamMutationResult {
  ok: boolean;
  available: boolean;
  error?: string;
}

function sortNewestFirst(exams: SavedCustomExam[]): SavedCustomExam[] {
  return [...exams].sort((a, b) => {
    if (b.addedAt !== a.addedAt) {
      return b.addedAt - a.addedAt;
    }
    return b.id.localeCompare(a.id);
  });
}

export async function listCustomExams(): Promise<CustomExamListResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAppDb();
    const tx = db.transaction(CUSTOM_EXAMS_STORE_NAME, 'readonly');
    const store = tx.objectStore(CUSTOM_EXAMS_STORE_NAME);
    const raw = (await requestToPromise(store.getAll())) as SavedCustomExam[];
    await waitForTransaction(tx);
    return {
      exams: sortNewestFirst(raw),
      available: true,
    };
  } catch (error) {
    return {
      exams: [],
      available: false,
      error: formatError(error),
    };
  } finally {
    db?.close();
  }
}

export async function saveCustomExam(
  entry: SavedCustomExam,
): Promise<CustomExamMutationResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAppDb();
    const tx = db.transaction(CUSTOM_EXAMS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(CUSTOM_EXAMS_STORE_NAME);
    await requestToPromise(store.put(entry));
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

export async function deleteCustomExam(
  id: string,
): Promise<CustomExamMutationResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAppDb();
    const tx = db.transaction(CUSTOM_EXAMS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(CUSTOM_EXAMS_STORE_NAME);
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

export async function clearCustomExams(): Promise<CustomExamMutationResult> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAppDb();
    const tx = db.transaction(CUSTOM_EXAMS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(CUSTOM_EXAMS_STORE_NAME);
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
