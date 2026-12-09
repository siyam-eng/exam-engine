import { beforeEach, describe, expect, it } from 'vitest';
import type { ActiveAttempt, HistoryEntry } from '../domain/types';
import {
  ACTIVE_ATTEMPT_STORAGE_KEY,
  ACTIVE_RESULT_STORAGE_KEY,
  clearActiveAttempt,
  clearActiveResult,
  loadActiveAttempt,
  loadActiveResult,
  saveActiveAttempt,
  saveActiveResult,
} from './activeAttempt';

const sampleAttempt: ActiveAttempt = {
  attemptId: 'att-1',
  exam: {
    examTitle: 'Sample DU B-Unit',
    durationMinutes: 45,
    negativeMark: 0.25,
    questions: [
      {
        id: 1,
        subject: 'English',
        question: 'Choose the correct word.',
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 1,
      },
    ],
  },
  overrides: {
    durationMinutes: 45,
    negativeMark: 0.25,
    optionLabelStyle: 'auto',
  },
  startedAt: 1_700_000_000_000,
  endsAt: 1_700_002_700_000,
  answers: { 1: 1 },
  flaggedIds: [1],
  currentQuestionIndex: 0,
};

const sampleHistoryEntry: HistoryEntry = {
  id: 'att-1',
  exam: sampleAttempt.exam,
  answers: { 1: 1 },
  flaggedIds: [1],
  overrides: sampleAttempt.overrides,
  startedAt: 1_700_000_000_000,
  submittedAt: 1_700_001_000_000,
  timeTakenSeconds: 1000,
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
        subject: 'English',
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

describe('activeAttempt localStorage persistence (ADR-0001)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, loads, and clears an active Attempt synchronously', () => {
    expect(loadActiveAttempt()).toBeNull();

    expect(saveActiveAttempt(sampleAttempt)).toBe(true);
    expect(window.localStorage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY)).not.toBeNull();
    expect(loadActiveAttempt()).toEqual(sampleAttempt);

    clearActiveAttempt();
    expect(loadActiveAttempt()).toBeNull();
  });

  it('recovers safely from corrupt JSON or malformed active Attempt payload', () => {
    window.localStorage.setItem(ACTIVE_ATTEMPT_STORAGE_KEY, '{not valid json');
    expect(loadActiveAttempt()).toBeNull();
    expect(window.localStorage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY)).toBeNull();

    window.localStorage.setItem(
      ACTIVE_ATTEMPT_STORAGE_KEY,
      JSON.stringify({ attemptId: 'broken', endsAt: 'not-a-number' }),
    );
    expect(loadActiveAttempt()).toBeNull();
    expect(window.localStorage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY)).toBeNull();
  });

  it('saves, loads, clears, and safely recovers active Result state', () => {
    expect(loadActiveResult()).toBeNull();

    expect(saveActiveResult(sampleHistoryEntry)).toBe(true);
    expect(window.localStorage.getItem(ACTIVE_RESULT_STORAGE_KEY)).not.toBeNull();
    expect(loadActiveResult()).toEqual(sampleHistoryEntry);

    clearActiveResult();
    expect(loadActiveResult()).toBeNull();

    window.localStorage.setItem(ACTIVE_RESULT_STORAGE_KEY, 'corrupt{{{');
    expect(loadActiveResult()).toBeNull();
    expect(window.localStorage.getItem(ACTIVE_RESULT_STORAGE_KEY)).toBeNull();
  });
});
