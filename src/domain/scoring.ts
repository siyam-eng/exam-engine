import type { AttemptResult, Exam, Question, SubjectBreakdown } from './types';

function roundNumber(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function computeStats(
  questions: readonly Question[],
  answers: Record<number, number>,
  negativeMark: number,
): Omit<AttemptResult, 'bySubject'> {
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;

  for (const question of questions) {
    const selected = answers[question.id];
    if (selected === undefined) {
      unanswered += 1;
    } else if (selected === question.correctIndex) {
      correct += 1;
    } else {
      wrong += 1;
    }
  }

  const attempted = correct + wrong;
  const total = questions.length;
  const negativeMarksDeducted = roundNumber(wrong * negativeMark, 4);
  const netScore = roundNumber(correct * 1 - wrong * negativeMark, 4);
  const accuracy = attempted > 0 ? roundNumber((correct / attempted) * 100, 2) : null;

  return {
    correct,
    wrong,
    unanswered,
    attempted,
    total,
    negativeMarksDeducted,
    netScore,
    accuracy,
  };
}

export function scoreAttempt(
  exam: Exam,
  answers: Record<number, number>,
  negativeMarkOverride?: number,
): AttemptResult {
  const negativeMark = negativeMarkOverride ?? exam.negativeMark;
  const overall = computeStats(exam.questions, answers, negativeMark);

  // Preserve Subject appearance order
  const subjectMap = new Map<string, Question[]>();
  for (const question of exam.questions) {
    const group = subjectMap.get(question.subject);
    if (group) {
      group.push(question);
    } else {
      subjectMap.set(question.subject, [question]);
    }
  }

  const bySubject: SubjectBreakdown[] = [];
  for (const [subject, subjectQuestions] of subjectMap.entries()) {
    bySubject.push({
      subject,
      ...computeStats(subjectQuestions, answers, negativeMark),
    });
  }

  return {
    ...overall,
    bySubject,
  };
}

/**
 * Builds a Retry Attempt Exam containing only Wrong and Unanswered Questions,
 * retaining only referenced Passages and computing a proportionally suggested duration.
 * Returns null if all Questions were answered correctly.
 */
export function buildRetryExam(
  exam: Exam,
  answers: Record<number, number>,
  durationMinutes: number,
): Exam | null {
  const retryQuestions = exam.questions.filter((question) => {
    const selected = answers[question.id];
    return selected === undefined || selected !== question.correctIndex;
  });

  if (retryQuestions.length === 0) {
    return null;
  }

  const totalCount = exam.questions.length;
  const subsetCount = retryQuestions.length;
  const suggestedDuration = Math.max(
    1,
    Math.round((durationMinutes * subsetCount) / totalCount),
  );

  const referencedPassageIds = new Set<string>();
  for (const question of retryQuestions) {
    if (question.passageId) {
      referencedPassageIds.add(question.passageId);
    }
  }

  const keptPassages = exam.passages?.filter((passage) =>
    referencedPassageIds.has(passage.id),
  );

  const retryTitle = exam.examTitle.endsWith('(Retry)')
    ? exam.examTitle
    : `${exam.examTitle} (Retry)`;

  const retryExam: Exam = {
    examTitle: retryTitle,
    durationMinutes: suggestedDuration,
    negativeMark: exam.negativeMark,
    questions: retryQuestions.map((q) => ({ ...q, options: [...q.options] })),
  };

  if (keptPassages && keptPassages.length > 0) {
    retryExam.passages = keptPassages.map((p) => ({ ...p }));
  }

  return retryExam;
}
