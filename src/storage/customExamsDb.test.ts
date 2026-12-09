import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HistoryEntry, SavedCustomExam } from '../domain/types';
import {
  clearCustomExams,
  deleteCustomExam,
  listCustomExams,
  saveCustomExam,
} from './customExamsDb';
import { clearHistory, listHistory, saveHistoryEntry } from './historyDb';

function makeCustomExam(index: number, addedAt: number): SavedCustomExam {
  return {
    id: `custom-${index}`,
    addedAt,
    exam: {
      examTitle: `Custom Exam #${index}`,
      durationMinutes: 45,
      negativeMark: 0.25,
      questions: [
        {
          id: 1,
          subject: 'Bangla',
          question: `প্রশ্ন ${index}`,
          options: ['ক', 'খ', 'গ', 'ঘ'],
          correctIndex: 0,
        },
      ],
    },
  };
}

function makeHistoryEntry(index: number, submittedAt: number): HistoryEntry {
  return {
    id: `hist-${index}`,
    exam: makeCustomExam(index, submittedAt).exam,
    answers: { 1: 0 },
    flaggedIds: [],
    overrides: { durationMinutes: 45, negativeMark: 0.25 },
    startedAt: submittedAt - 60_000,
    submittedAt,
    timeTakenSeconds: 60,
    autoSubmittedReason: null,
    result: {
      correct: 1,
      wrong: 0,
      unanswered: 0,
      attempted: 1,
      total: 1,
      negativeMarksDeducted: 0,
      netScore: 1,
      accuracy: 100,
      bySubject: [
        {
          subject: 'Bangla',
          correct: 1,
          wrong: 0,
          unanswered: 0,
          attempted: 1,
          total: 1,
          negativeMarksDeducted: 0,
          netScore: 1,
          accuracy: 100,
        },
      ],
    },
  };
}

describe('customExamsDb IndexedDB persistence (ADR-0001 v2)', () => {
  const originalIndexedDB = globalThis.indexedDB;

  beforeEach(async () => {
    await clearCustomExams();
    await clearHistory();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDB,
      configurable: true,
      writable: true,
    });
  });

  it('saves, lists newest-first, deletes, and clears Custom Exams', async () => {
    expect((await saveCustomExam(makeCustomExam(1, 1_000))).ok).toBe(true);
    expect((await saveCustomExam(makeCustomExam(2, 3_000))).ok).toBe(true);
    expect((await saveCustomExam(makeCustomExam(3, 2_000))).ok).toBe(true);

    const listed = await listCustomExams();
    expect(listed.available).toBe(true);
    expect(listed.exams.map((e) => e.id)).toEqual(['custom-2', 'custom-3', 'custom-1']);

    const deleted = await deleteCustomExam('custom-3');
    expect(deleted.ok).toBe(true);
    expect((await listCustomExams()).exams.map((e) => e.id)).toEqual([
      'custom-2',
      'custom-1',
    ]);

    const cleared = await clearCustomExams();
    expect(cleared.ok).toBe(true);
    expect((await listCustomExams()).exams).toEqual([]);
  });

  it('does NOT evict Custom Exams when History reaches 15+ entries, and deleting a Custom Exam preserves History', async () => {
    for (let i = 1; i <= 18; i += 1) {
      expect((await saveCustomExam(makeCustomExam(i, i * 1_000))).ok).toBe(true);
      expect((await saveHistoryEntry(makeHistoryEntry(i, i * 1_000))).ok).toBe(true);
    }

    // History capped at 15, Custom Exams uncapped (all 18 retained)
    expect((await listHistory()).entries).toHaveLength(15);
    expect((await listCustomExams()).exams).toHaveLength(18);

    // Deleting a Custom Exam leaves History untouched
    await deleteCustomExam('custom-18');
    expect((await listCustomExams()).exams).toHaveLength(17);
    expect((await listHistory()).entries).toHaveLength(15);
  });

  it('degrades gracefully when IndexedDB is unavailable', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const listed = await listCustomExams();
    expect(listed.available).toBe(false);
    expect(listed.exams).toEqual([]);
    expect(listed.error).toBeTruthy();

    const saved = await saveCustomExam(makeCustomExam(1, 1_000));
    expect(saved.ok).toBe(false);
    expect(saved.available).toBe(false);
    expect(saved.error).toBeTruthy();

    const deleted = await deleteCustomExam('custom-1');
    expect(deleted.ok).toBe(false);
    expect(deleted.available).toBe(false);
  });
});
