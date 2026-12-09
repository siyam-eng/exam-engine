import { describe, expect, it } from 'vitest';
import {
  parseExamJson,
  stripAnswerSecrets,
  validateExamData,
} from './parser';

const validExamObject = {
  examTitle: 'DU B-Unit Practice Test 1',
  durationMinutes: 45,
  negativeMark: 0.25,
  passages: [
    {
      id: 'p1',
      title: 'Reading Passage (Questions 1–2)',
      text: 'Language shapes thought.\nIt also preserves culture.',
    },
  ],
  questions: [
    {
      id: 1,
      subject: 'English',
      passageId: 'p1',
      question: 'According to the passage, what does language shape?',
      options: ['Thought', 'Weather', 'Geography', 'Currency'],
      correctIndex: 0,
      explanation: 'The first sentence states that language shapes thought.',
    },
    {
      id: '2',
      subject: 'Bangla',
      passage: 'মোদের গরব, মোদের আশা',
      question: 'চরণটির রচয়িতা কে?',
      options: ['অতুলপ্রসাদ সেন', 'রবীন্দ্রনাথ ঠাকুর', 'কাজী নজরুল ইসলাম', 'জীবনানন্দ দাশ'],
      correctIndex: 0,
    },
  ],
};

describe('parseExamJson', () => {
  it('parses a valid Exam JSON string and coerces numeric string ids', () => {
    const result = parseExamJson(JSON.stringify(validExamObject));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.exam.examTitle).toBe('DU B-Unit Practice Test 1');
    expect(result.exam.durationMinutes).toBe(45);
    expect(result.exam.negativeMark).toBe(0.25);
    expect(result.exam.passages).toHaveLength(1);
    expect(result.exam.questions).toHaveLength(2);
    expect(result.exam.questions[1].id).toBe(2);
    expect(result.exam.questions[1].explanation).toBeUndefined();
  });

  it('strips leading and trailing markdown code fences before parsing', () => {
    const fenced = `\n\`\`\`json\n${JSON.stringify(validExamObject, null, 2)}\n\`\`\`\n`;
    const result = parseExamJson(fenced);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.exam.examTitle).toBe('DU B-Unit Practice Test 1');
  });

  it('strips plain markdown code fences without language tag', () => {
    const fenced = `\`\`\`\n${JSON.stringify(validExamObject)}\n\`\`\``;
    const result = parseExamJson(fenced);
    expect(result.ok).toBe(true);
  });

  it('allows negativeMark of 0 and 2 to 5 options', () => {
    const exam = {
      examTitle: 'Zero Penalty Test',
      durationMinutes: 10,
      negativeMark: 0,
      questions: [
        {
          id: 1,
          subject: 'General Knowledge',
          question: 'True or False: Dhaka is the capital of Bangladesh.',
          options: ['True', 'False'],
          correctIndex: 0,
        },
        {
          id: 2,
          subject: 'General Knowledge',
          question: 'Pick E.',
          options: ['A', 'B', 'C', 'D', 'E'],
          correctIndex: 4,
        },
      ],
    };
    const result = parseExamJson(JSON.stringify(exam));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.exam.negativeMark).toBe(0);
    expect(result.exam.questions[1].correctIndex).toBe(4);
  });

  it('returns a clear issue for malformed JSON syntax', () => {
    const result = parseExamJson('{ "examTitle": "Broken" ');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].path).toBe('root');
    expect(result.issues[0].message).toMatch(/invalid json/i);
  });

  it('collects ALL validation issues at once instead of stopping at the first', () => {
    const broken = {
      examTitle: '   ',
      durationMinutes: 0,
      negativeMark: -0.25,
      passages: [
        { id: '', text: '' },
        { id: 'dup', text: 'First' },
        { id: 'dup', text: 'Second' },
      ],
      questions: [
        {
          id: 1,
          subject: '',
          question: '  ',
          options: ['Only one'],
          correctIndex: 3,
          passageId: 'missing-passage',
          explanation: 123,
        },
        {
          id: 1,
          subject: 'English',
          question: 'Duplicate id and too many options',
          options: ['1', '2', '3', '4', '5', '6'],
          correctIndex: 1.5,
        },
        {
          id: 'not-a-number',
          subject: 'Bangla',
          question: 'Empty option inside list',
          options: ['Valid', '   '],
          correctIndex: 0,
        },
      ],
    };

    const result = validateExamData(broken);
    expect(result.ok).toBe(false);
    if (result.ok) return;

    const paths = result.issues.map((issue) => issue.path);
    expect(paths).toContain('examTitle');
    expect(paths).toContain('durationMinutes');
    expect(paths).toContain('negativeMark');
    expect(paths).toContain('passages[0].id');
    expect(paths).toContain('passages[0].text');
    expect(paths).toContain('passages[2].id');
    expect(paths).toContain('questions[0].subject');
    expect(paths).toContain('questions[0].question');
    expect(paths).toContain('questions[0].options');
    expect(paths).toContain('questions[0].correctIndex');
    expect(paths).toContain('questions[0].passageId');
    expect(paths).toContain('questions[0].explanation');
    expect(paths).toContain('questions[1].id');
    expect(paths).toContain('questions[1].options');
    expect(paths).toContain('questions[1].correctIndex');
    expect(paths).toContain('questions[2].id');
    expect(paths).toContain('questions[2].options[1]');
  });

  it('rejects empty questions array', () => {
    const result = validateExamData({
      examTitle: 'Empty Exam',
      durationMinutes: 30,
      negativeMark: 0.25,
      questions: [],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((i) => i.path === 'questions')).toBe(true);
  });
});

describe('stripAnswerSecrets', () => {
  it('removes correctIndex and explanation from every Question without mutating the source Exam', () => {
    const parsed = validateExamData(validExamObject);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const safeExam = stripAnswerSecrets(parsed.exam);
    expect(safeExam.examTitle).toBe(parsed.exam.examTitle);
    expect(safeExam.passages).toEqual(parsed.exam.passages);
    expect(safeExam.questions).toHaveLength(2);

    for (const q of safeExam.questions) {
      expect('correctIndex' in q).toBe(false);
      expect('explanation' in q).toBe(false);
    }

    // Source Exam must remain intact
    expect(parsed.exam.questions[0].correctIndex).toBe(0);
    expect(parsed.exam.questions[0].explanation).toBe(
      'The first sentence states that language shapes thought.',
    );
  });
});
