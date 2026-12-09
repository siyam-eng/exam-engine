import { describe, expect, it } from 'vitest';
import { TEST_DU_EXAM } from '../test/fixtures';
import { EXTRACTION_PROMPT } from './extractionPrompt';
import { createFocusExamRegistry, getFocusExams, loadFocusExam } from './focusExams';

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

describe('Focus Exam Registry', () => {
  it('exposes enriched metadata for all 7 built-in Focus Exams matching their JSON payloads', async () => {
    const exams = getFocusExams();
    expect(exams).toHaveLength(7);

    for (const meta of exams) {
      const loaded = await loadFocusExam(meta.slug);
      expect(loaded.ok).toBe(true);
      if (!loaded.ok) continue;

      expect(meta.label).toBe(loaded.exam.examTitle);
      expect(meta.questionCount).toBe(loaded.exam.questions.length);
      expect(meta.durationMinutes).toBe(loaded.exam.durationMinutes);
      expect(meta.passageCount).toBe(loaded.exam.passages?.length ?? 0);
    }
  });

  it('sorts by subject group, falls back cleanly for unknown slugs, and lazy-loads validated Exams', async () => {
    const validRaw = JSON.stringify(TEST_DU_EXAM);
    const registry = createFocusExamRegistry({
      './exams/gk-paper-final-2.json': async () => validRaw,
      './exams/english-subject-final.json': async () => validRaw,
      './exams/bangla-paper-final-2.json': async () => validRaw,
      './exams/english-paper-final-1.json': async () => validRaw,
      './exams/bangla-paper-final-1.json': async () => validRaw,
      './exams/gk-paper-final-1.json': async () => validRaw,
      './exams/english-paper-final-2.json': async () => '{ invalid json',
      './exams/custom-slug-test.json': async () => validRaw,
    });

    expect(registry.exams.map((e) => e.slug)).toEqual([
      'bangla-paper-final-1',
      'bangla-paper-final-2',
      'english-paper-final-1',
      'english-paper-final-2',
      'english-subject-final',
      'gk-paper-final-1',
      'gk-paper-final-2',
      'custom-slug-test',
    ]);

    expect(registry.exams[0]).toEqual({
      slug: 'bangla-paper-final-1',
      label: 'Focus Bangla Paper Final 01',
      subjectGroup: 'Bangla',
      subjects: ['Bangla'],
      questionCount: 60,
      durationMinutes: 45,
      passageCount: 0,
    });
    expect(registry.exams[5]).toEqual({
      slug: 'gk-paper-final-1',
      label: 'Focus GK Paper Final 01 (বাংলাদেশ বিষয়াবলি)',
      subjectGroup: 'General Knowledge',
      subjects: ['General Knowledge'],
      questionCount: 100,
      durationMinutes: 80,
      passageCount: 0,
    });
    expect(registry.exams[7]).toEqual({
      slug: 'custom-slug-test',
      label: 'Custom Slug Test',
      subjectGroup: 'Other',
      subjects: ['Other'],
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
