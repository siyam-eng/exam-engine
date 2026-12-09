import { describe, expect, it } from 'vitest';
import { parseExamJson } from '../domain/parser';
import { EXTRACTION_PROMPT } from './extractionPrompt';
import { SAMPLE_EXAM } from './sampleExam';
import { createFocusExamRegistry } from './focusExams';

describe('EXTRACTION_PROMPT', () => {
  it('documents the canonical schema, ADR-0003 markup, Unicode rule, and answer verification', () => {
    expect(EXTRACTION_PROMPT).toContain('examTitle');
    expect(EXTRACTION_PROMPT).toContain('durationMinutes');
    expect(EXTRACTION_PROMPT).toContain('negativeMark');
    expect(EXTRACTION_PROMPT).toContain('passages');
    expect(EXTRACTION_PROMPT).toContain('passageId');
    expect(EXTRACTION_PROMPT).toContain('__underline__');
    expect(EXTRACTION_PROMPT).toContain('**bold**');
    expect(EXTRACTION_PROMPT).toContain('*italic*');
    expect(EXTRACTION_PROMPT).toMatch(/unicode/i);
    expect(EXTRACTION_PROMPT).toMatch(/bijoy/i);
    expect(EXTRACTION_PROMPT).toContain('correctIndex');
  });
});

describe('SAMPLE_EXAM', () => {
  it('is a valid 8-question DU B-Unit Exam covering Bangla, English (passage + underline), and GK', () => {
    const parsed = parseExamJson(JSON.stringify(SAMPLE_EXAM));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.exam.questions).toHaveLength(8);

    const bySubject = parsed.exam.questions.reduce<Record<string, number>>(
      (acc, q) => {
        acc[q.subject] = (acc[q.subject] ?? 0) + 1;
        return acc;
      },
      {},
    );
    expect(bySubject['Bangla']).toBe(2);
    expect(bySubject['English']).toBe(4);
    expect(bySubject['General Knowledge']).toBe(2);

    // At least one shared reading passage referenced by 2 English questions
    expect(parsed.exam.passages?.length).toBeGreaterThanOrEqual(1);
    const sharedPassageQuestions = parsed.exam.questions.filter(
      (q) => q.passageId === parsed.exam.passages?.[0].id,
    );
    expect(sharedPassageQuestions).toHaveLength(2);

    // At least one __underline__ question
    expect(
      parsed.exam.questions.some((q) => /__.+?__/.test(q.question)),
    ).toBe(true);
  });
});

describe('createFocusExamRegistry', () => {
  it('discovers, labels, sorts by subject group, and lazy-loads validated Focus Exams', async () => {
    const validRaw = JSON.stringify(SAMPLE_EXAM);
    const registry = createFocusExamRegistry({
      './exams/gk-paper-final-2.json': async () => validRaw,
      './exams/english-subject-final.json': async () => validRaw,
      './exams/bangla-paper-final-2.json': async () => validRaw,
      './exams/english-paper-final-1.json': async () => validRaw,
      './exams/bangla-paper-final-1.json': async () => validRaw,
      './exams/gk-paper-final-1.json': async () => validRaw,
      './exams/english-paper-final-2.json': async () => '{ invalid json',
    });

    expect(registry.exams.map((e) => e.slug)).toEqual([
      'bangla-paper-final-1',
      'bangla-paper-final-2',
      'english-paper-final-1',
      'english-paper-final-2',
      'english-subject-final',
      'gk-paper-final-1',
      'gk-paper-final-2',
    ]);

    expect(registry.exams[0]).toEqual({
      slug: 'bangla-paper-final-1',
      label: 'Bangla Paper Final 1',
      subjectGroup: 'Bangla',
    });
    expect(registry.exams[5]).toEqual({
      slug: 'gk-paper-final-1',
      label: 'GK Paper Final 1',
      subjectGroup: 'General Knowledge',
    });

    const loaded = await registry.loadFocusExam('bangla-paper-final-1');
    expect(loaded.ok).toBe(true);

    const invalid = await registry.loadFocusExam('english-paper-final-2');
    expect(invalid.ok).toBe(false);

    const missing = await registry.loadFocusExam('nonexistent-exam');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.issues[0].message).toMatch(/not found/i);
    }
  });
});
