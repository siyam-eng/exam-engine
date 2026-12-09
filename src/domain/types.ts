export type OptionLabelStyle = 'auto' | 'bangla' | 'latin';

export interface Passage {
  id: string;
  title?: string;
  text: string;
}

export interface Question {
  id: number;
  subject: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  passage?: string;
  passageId?: string;
}

export interface Exam {
  examTitle: string;
  durationMinutes: number;
  negativeMark: number;
  passages?: Passage[];
  questions: Question[];
}

/**
 * Answer-isolated projection of a Question used during an active Attempt
 * so correctIndex and explanation are never exposed before submission.
 */
export type AttemptQuestion = Omit<Question, 'correctIndex' | 'explanation'>;

/**
 * Answer-isolated projection of an Exam used while rendering an active Attempt.
 */
export type AttemptExam = Omit<Exam, 'questions'> & {
  questions: AttemptQuestion[];
};

export interface ExamOverrides {
  durationMinutes: number;
  negativeMark: number;
  optionLabelStyle?: OptionLabelStyle;
}

export type AutoSubmittedReason = 'deadline-expired' | 'expired-on-reload';

export interface ActiveAttempt {
  attemptId: string;
  exam: Exam;
  overrides: ExamOverrides;
  startedAt: number;
  /** Wall-clock Deadline (ms since epoch) per ADR-0002. */
  endsAt: number;
  /** Map from Question id to selected 0-based Option index. */
  answers: Record<number, number>;
  flaggedIds: number[];
  currentQuestionIndex?: number;
  isRetryAttempt?: boolean;
}

export interface SubjectBreakdown {
  subject: string;
  correct: number;
  wrong: number;
  unanswered: number;
  attempted: number;
  total: number;
  negativeMarksDeducted: number;
  netScore: number;
  /** Percentage (0–100) of attempted Questions answered correctly, or null if zero attempted. */
  accuracy: number | null;
}

export interface AttemptResult {
  correct: number;
  wrong: number;
  unanswered: number;
  attempted: number;
  total: number;
  negativeMarksDeducted: number;
  netScore: number;
  /** Percentage (0–100) of attempted Questions answered correctly, or null if zero attempted. */
  accuracy: number | null;
  bySubject: SubjectBreakdown[];
}

export interface HistoryEntry {
  id: string;
  exam: Exam;
  answers: Record<number, number>;
  flaggedIds: number[];
  overrides: ExamOverrides;
  startedAt: number;
  submittedAt: number;
  timeTakenSeconds: number;
  autoSubmittedReason: AutoSubmittedReason | null;
  result: AttemptResult;
  isRetryAttempt?: boolean;
}

export interface SavedCustomExam {
  id: string;
  exam: Exam;
  addedAt: number;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ParseExamResult =
  | { ok: true; exam: Exam }
  | { ok: false; issues: ValidationIssue[] };

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'newline' }
  | { type: 'bold'; children: InlineToken[] }
  | { type: 'italic'; children: InlineToken[] }
  | { type: 'underline'; children: InlineToken[] };
