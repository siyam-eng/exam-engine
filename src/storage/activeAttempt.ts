import type { ActiveAttempt, HistoryEntry } from '../domain/types';

export const ACTIVE_ATTEMPT_STORAGE_KEY = 'exam-engine:active-attempt:v1';
export const ACTIVE_RESULT_STORAGE_KEY = 'exam-engine:active-result:v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidActiveAttempt(value: unknown): value is ActiveAttempt {
  if (!isRecord(value)) return false;
  if (typeof value.attemptId !== 'string' || value.attemptId.length === 0) return false;
  if (typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt)) return false;
  if (typeof value.endsAt !== 'number' || !Number.isFinite(value.endsAt)) return false;
  if (!isRecord(value.exam) || !Array.isArray(value.exam.questions)) return false;
  if (!isRecord(value.overrides)) return false;
  if (!isRecord(value.answers)) return false;
  if (!Array.isArray(value.flaggedIds)) return false;
  return true;
}

function isValidHistoryEntry(value: unknown): value is HistoryEntry {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.submittedAt !== 'number' || !Number.isFinite(value.submittedAt)) return false;
  if (!isRecord(value.exam) || !Array.isArray(value.exam.questions)) return false;
  if (!isRecord(value.result) || !Array.isArray(value.result.bySubject)) return false;
  if (!isRecord(value.answers)) return false;
  if (!Array.isArray(value.flaggedIds)) return false;
  return true;
}

export function loadActiveAttempt(): ActiveAttempt | null {
  const storage = getStorage();
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValidActiveAttempt(parsed)) {
      return parsed;
    }
  } catch {
    // Fall through to clear corrupt payload
  }

  clearActiveAttempt();
  return null;
}

export function saveActiveAttempt(attempt: ActiveAttempt): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(ACTIVE_ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
    return true;
  } catch {
    return false;
  }
}

export function clearActiveAttempt(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_ATTEMPT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function loadActiveResult(): HistoryEntry | null {
  const storage = getStorage();
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(ACTIVE_RESULT_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValidHistoryEntry(parsed)) {
      return parsed;
    }
  } catch {
    // Fall through to clear corrupt payload
  }

  clearActiveResult();
  return null;
}

export function saveActiveResult(entry: HistoryEntry): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(ACTIVE_RESULT_STORAGE_KEY, JSON.stringify(entry));
    return true;
  } catch {
    return false;
  }
}

export function clearActiveResult(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_RESULT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
