import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HistoryEntry } from '../domain/types';
import {
  MAX_HISTORY_ENTRIES,
  clearHistory,
  deleteHistoryEntry,
  getHistoryEntry,
  listHistory,
  saveHistoryEntry,
} from './historyDb';

function makeEntry(index: number, submittedAt: number): HistoryEntry {
  return {
    id: `entry-${index}`,
    exam: {
      examTitle: `Exam #${index}`,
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

describe('historyDb IndexedDB persistence (ADR-0001)', () => {
  const originalIndexedDB = globalThis.indexedDB;

  beforeEach(async () => {
    await clearHistory();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDB,
      configurable: true,
      writable: true,
    });
  });

  it('saves, lists newest-first, fetches by id, deletes, and clears HistoryEntries', async () => {
    const older = makeEntry(1, 1_000);
    const newer = makeEntry(2, 2_000);
    const middle = makeEntry(3, 1_500);

    expect((await saveHistoryEntry(older)).ok).toBe(true);
    expect((await saveHistoryEntry(newer)).ok).toBe(true);
    expect((await saveHistoryEntry(middle)).ok).toBe(true);

    const listed = await listHistory();
    expect(listed.available).toBe(true);
    expect(listed.entries.map((e) => e.id)).toEqual(['entry-2', 'entry-3', 'entry-1']);

    const fetched = await getHistoryEntry('entry-3');
    expect(fetched.available).toBe(true);
    expect(fetched.entry?.exam.examTitle).toBe('Exam #3');

    const missing = await getHistoryEntry('does-not-exist');
    expect(missing.available).toBe(true);
    expect(missing.entry).toBeNull();

    const deleted = await deleteHistoryEntry('entry-3');
    expect(deleted.ok).toBe(true);
    expect((await listHistory()).entries.map((e) => e.id)).toEqual([
      'entry-2',
      'entry-1',
    ]);

    const cleared = await clearHistory();
    expect(cleared.ok).toBe(true);
    expect((await listHistory()).entries).toEqual([]);
  });

  it('automatically evicts the oldest HistoryEntries beyond the 15-entry cap', async () => {
    expect(MAX_HISTORY_ENTRIES).toBe(15);

    for (let i = 1; i <= 18; i += 1) {
      const res = await saveHistoryEntry(makeEntry(i, i * 1_000));
      expect(res.ok).toBe(true);
    }

    const listed = await listHistory();
    expect(listed.available).toBe(true);
    expect(listed.entries).toHaveLength(15);
    // Newest 15 kept: entry-18 down to entry-4; oldest 3 (entry-1..entry-3) evicted
    expect(listed.entries[0].id).toBe('entry-18');
    expect(listed.entries[14].id).toBe('entry-4');
    expect((await getHistoryEntry('entry-1')).entry).toBeNull();
    expect((await getHistoryEntry('entry-3')).entry).toBeNull();
    expect((await getHistoryEntry('entry-4')).entry).not.toBeNull();
  });

  it('degrades gracefully without throwing when IndexedDB is unavailable', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    const listRes = await listHistory();
    expect(listRes.available).toBe(false);
    expect(listRes.entries).toEqual([]);
    expect(listRes.error).toBeTruthy();

    const saveRes = await saveHistoryEntry(makeEntry(1, 1_000));
    expect(saveRes.ok).toBe(false);
    expect(saveRes.available).toBe(false);
    expect(saveRes.error).toBeTruthy();

    const getRes = await getHistoryEntry('entry-1');
    expect(getRes.available).toBe(false);
    expect(getRes.entry).toBeNull();

    const delRes = await deleteHistoryEntry('entry-1');
    expect(delRes.ok).toBe(false);
    expect(delRes.available).toBe(false);

    const clearRes = await clearHistory();
    expect(clearRes.ok).toBe(false);
    expect(clearRes.available).toBe(false);
  });
});
