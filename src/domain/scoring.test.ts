import { describe, expect, it } from 'vitest';
import type { Exam } from './types';
import { buildRetryExam, scoreAttempt } from './scoring';

const sampleExam: Exam = {
  examTitle: 'DU B-Unit Mini Exam',
  durationMinutes: 30,
  negativeMark: 0.25,
  passages: [
    { id: 'p1', title: 'Passage 1', text: 'Shared English passage.' },
    { id: 'p2', title: 'Passage 2', text: 'Second passage.' },
  ],
  questions: [
    {
      id: 1,
      subject: 'English',
      passageId: 'p1',
      question: 'Q1',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
    },
    {
      id: 2,
      subject: 'Bangla',
      question: 'Q2',
      options: ['ক', 'খ', 'গ', 'ঘ'],
      correctIndex: 1,
    },
    {
      id: 3,
      subject: 'English',
      passageId: 'p1',
      question: 'Q3',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 2,
    },
    {
      id: 4,
      subject: 'General Knowledge',
      passageId: 'p2',
      question: 'Q4',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 3,
    },
    {
      id: 5,
      subject: 'Bangla',
      question: 'Q5',
      options: ['ক', 'খ', 'গ', 'ঘ'],
      correctIndex: 0,
    },
  ],
};

describe('scoreAttempt', () => {
  it('computes netScore, negativeMarksDeducted, accuracy, and subject breakdown in appearance order', () => {
    // Q1 (English): correct (0)
    // Q2 (Bangla): wrong (0 !== 1)
    // Q3 (English): wrong (1 !== 2)
    // Q4 (GK): unanswered
    // Q5 (Bangla): correct (0)
    const result = scoreAttempt(sampleExam, { 1: 0, 2: 0, 3: 1, 5: 0 });

    expect(result.correct).toBe(2);
    expect(result.wrong).toBe(2);
    expect(result.unanswered).toBe(1);
    expect(result.attempted).toBe(4);
    expect(result.total).toBe(5);
    expect(result.negativeMarksDeducted).toBe(0.5);
    expect(result.netScore).toBe(1.5);
    expect(result.accuracy).toBe(50);

    // Subject appearance order: English, Bangla, General Knowledge
    expect(result.bySubject.map((s) => s.subject)).toEqual([
      'English',
      'Bangla',
      'General Knowledge',
    ]);

    expect(result.bySubject[0]).toEqual({
      subject: 'English',
      correct: 1,
      wrong: 1,
      unanswered: 0,
      attempted: 2,
      total: 2,
      negativeMarksDeducted: 0.25,
      netScore: 0.75,
      accuracy: 50,
    });

    expect(result.bySubject[2]).toEqual({
      subject: 'General Knowledge',
      correct: 0,
      wrong: 0,
      unanswered: 1,
      attempted: 0,
      total: 1,
      negativeMarksDeducted: 0,
      netScore: 0,
      accuracy: null,
    });
  });

  it('returns null accuracy when zero questions are attempted and allows negative netScore', () => {
    const zeroAttempt = scoreAttempt(sampleExam, {});
    expect(zeroAttempt.attempted).toBe(0);
    expect(zeroAttempt.unanswered).toBe(5);
    expect(zeroAttempt.netScore).toBe(0);
    expect(zeroAttempt.accuracy).toBeNull();

    const allWrong = scoreAttempt(sampleExam, { 1: 3, 2: 3, 3: 0, 4: 0, 5: 1 });
    expect(allWrong.correct).toBe(0);
    expect(allWrong.wrong).toBe(5);
    expect(allWrong.negativeMarksDeducted).toBe(1.25);
    expect(allWrong.netScore).toBe(-1.25);
    expect(allWrong.accuracy).toBe(0);
  });

  it('avoids floating-point drift when negativeMark is 0.1 or 0.2 and respects negativeMark override', () => {
    // 3 wrong * 0.1 = 0.30000000000000004 in IEEE 754 without rounding
    const result = scoreAttempt(sampleExam, { 1: 0, 2: 0, 3: 0, 4: 0 }, 0.1);
    expect(result.negativeMarksDeducted).toBe(0.3);
    expect(result.netScore).toBe(0.7);
    expect(Object.is(result.negativeMarksDeducted, -0)).toBe(false);

    // Override to 0 disables negative marks
    const noPenalty = scoreAttempt(sampleExam, { 1: 3, 2: 3 }, 0);
    expect(noPenalty.negativeMarksDeducted).toBe(0);
    expect(noPenalty.netScore).toBe(0);
    expect(Object.is(noPenalty.netScore, -0)).toBe(false);
  });
});

describe('buildRetryExam', () => {
  it('filters to wrong and unanswered questions, prunes unreferenced passages, and scales duration proportionally', () => {
    // Q1 correct (uses p1), Q3 correct (uses p1), Q5 correct
    // Remaining: Q2 (wrong, no passage), Q4 (unanswered, uses p2) => 2 of 5 questions
    // Suggested duration: round(30 * 2 / 5) = 12
    const retry = buildRetryExam(sampleExam, { 1: 0, 2: 0, 3: 2, 5: 0 }, 30);

    expect(retry).not.toBeNull();
    if (!retry) return;

    expect(retry.questions.map((q) => q.id)).toEqual([2, 4]);
    expect(retry.passages).toEqual([
      { id: 'p2', title: 'Passage 2', text: 'Second passage.' },
    ]);
    expect(retry.durationMinutes).toBe(12);
    expect(retry.negativeMark).toBe(0.25);
    expect(retry.examTitle).toContain('DU B-Unit Mini Exam');
  });

  it('enforces a minimum suggested duration of 1 minute', () => {
    // 1 of 5 questions with 2 minute base -> round(2 * 1 / 5) = 0 -> clamped to 1
    const retry = buildRetryExam(sampleExam, { 1: 0, 2: 1, 3: 2, 4: 3 }, 2);
    expect(retry).not.toBeNull();
    expect(retry?.questions.map((q) => q.id)).toEqual([5]);
    expect(retry?.passages).toBeUndefined();
    expect(retry?.durationMinutes).toBe(1);
  });

  it('returns null when every question was answered correctly', () => {
    const retry = buildRetryExam(sampleExam, { 1: 0, 2: 1, 3: 2, 4: 3, 5: 0 }, 30);
    expect(retry).toBeNull();
  });
});
