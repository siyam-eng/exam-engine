import type {
  AttemptExam,
  Exam,
  ParseExamResult,
  Passage,
  Question,
  ValidationIssue,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripCodeFences(raw: string): string {
  let cleaned = raw.replace(/^\uFEFF/, '').trim();
  const fenceMatch = cleaned.match(/^```(?:json|JSON)?\s*\r?\n([\s\S]*?)\r?\n?```\s*$/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  return cleaned;
}

function coerceQuestionId(rawId: unknown): number | null {
  if (typeof rawId === 'number' && Number.isInteger(rawId) && Number.isFinite(rawId)) {
    return rawId;
  }
  if (typeof rawId === 'string') {
    const trimmed = rawId.trim();
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

export function validateExamData(data: unknown): ParseExamResult {
  const issues: ValidationIssue[] = [];

  if (!isRecord(data)) {
    return {
      ok: false,
      issues: [{ path: 'root', message: 'Exam JSON root must be a JSON object.' }],
    };
  }

  // examTitle
  let examTitle = '';
  if (typeof data.examTitle !== 'string' || data.examTitle.trim().length === 0) {
    issues.push({
      path: 'examTitle',
      message: 'examTitle must be a non-empty string.',
    });
  } else {
    examTitle = data.examTitle.trim();
  }

  // durationMinutes
  let durationMinutes = 0;
  if (
    typeof data.durationMinutes !== 'number' ||
    !Number.isFinite(data.durationMinutes) ||
    data.durationMinutes <= 0
  ) {
    issues.push({
      path: 'durationMinutes',
      message: 'durationMinutes must be a positive number greater than 0.',
    });
  } else {
    durationMinutes = data.durationMinutes;
  }

  // negativeMark
  let negativeMark = 0;
  if (
    typeof data.negativeMark !== 'number' ||
    !Number.isFinite(data.negativeMark) ||
    data.negativeMark < 0
  ) {
    issues.push({
      path: 'negativeMark',
      message: 'negativeMark must be a number greater than or equal to 0.',
    });
  } else {
    negativeMark = data.negativeMark;
  }

  // passages (optional)
  const passageIds = new Set<string>();
  let normalizedPassages: Passage[] | undefined;

  if (data.passages !== undefined) {
    if (!Array.isArray(data.passages)) {
      issues.push({
        path: 'passages',
        message: 'passages must be an array when provided.',
      });
    } else {
      normalizedPassages = [];
      data.passages.forEach((rawPassage, idx) => {
        const basePath = `passages[${idx}]`;
        if (!isRecord(rawPassage)) {
          issues.push({
            path: basePath,
            message: 'Each Passage must be an object.',
          });
          return;
        }

        let passageId = '';
        if (typeof rawPassage.id !== 'string' || rawPassage.id.trim().length === 0) {
          issues.push({
            path: `${basePath}.id`,
            message: 'Passage id must be a non-empty string.',
          });
        } else {
          passageId = rawPassage.id.trim();
          if (passageIds.has(passageId)) {
            issues.push({
              path: `${basePath}.id`,
              message: `Duplicate Passage id "${passageId}".`,
            });
          } else {
            passageIds.add(passageId);
          }
        }

        let passageText = '';
        if (typeof rawPassage.text !== 'string' || rawPassage.text.trim().length === 0) {
          issues.push({
            path: `${basePath}.text`,
            message: 'Passage text must be a non-empty string.',
          });
        } else {
          passageText = rawPassage.text;
        }

        let passageTitle: string | undefined;
        if (rawPassage.title !== undefined) {
          if (typeof rawPassage.title !== 'string') {
            issues.push({
              path: `${basePath}.title`,
              message: 'Passage title must be a string when provided.',
            });
          } else if (rawPassage.title.trim().length > 0) {
            passageTitle = rawPassage.title.trim();
          }
        }

        if (passageId && passageText) {
          const passage: Passage = { id: passageId, text: passageText };
          if (passageTitle !== undefined) {
            passage.title = passageTitle;
          }
          normalizedPassages!.push(passage);
        }
      });
    }
  }

  // questions (required, non-empty)
  const seenQuestionIds = new Set<number>();
  const normalizedQuestions: Question[] = [];

  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    issues.push({
      path: 'questions',
      message: 'questions must be a non-empty array.',
    });
  } else {
    data.questions.forEach((rawQuestion, idx) => {
      const basePath = `questions[${idx}]`;
      if (!isRecord(rawQuestion)) {
        issues.push({
          path: basePath,
          message: 'Each Question must be an object.',
        });
        return;
      }

      // id
      const coercedId = coerceQuestionId(rawQuestion.id);
      if (coercedId === null) {
        issues.push({
          path: `${basePath}.id`,
          message: 'Question id must be an integer (or numeric string).',
        });
      } else if (seenQuestionIds.has(coercedId)) {
        issues.push({
          path: `${basePath}.id`,
          message: `Duplicate Question id ${coercedId}.`,
        });
      } else {
        seenQuestionIds.add(coercedId);
      }

      // subject
      let subject = '';
      if (typeof rawQuestion.subject !== 'string' || rawQuestion.subject.trim().length === 0) {
        issues.push({
          path: `${basePath}.subject`,
          message: 'Question subject must be a non-empty string.',
        });
      } else {
        subject = rawQuestion.subject.trim();
      }

      // question text
      let questionText = '';
      if (typeof rawQuestion.question !== 'string' || rawQuestion.question.trim().length === 0) {
        issues.push({
          path: `${basePath}.question`,
          message: 'Question text must be a non-empty string.',
        });
      } else {
        questionText = rawQuestion.question;
      }

      // options (2..5 non-empty strings)
      const normalizedOptions: string[] = [];
      let optionsLength = 0;
      if (!Array.isArray(rawQuestion.options)) {
        issues.push({
          path: `${basePath}.options`,
          message: 'Question options must be an array of 2 to 5 non-empty strings.',
        });
      } else {
        optionsLength = rawQuestion.options.length;
        if (optionsLength < 2 || optionsLength > 5) {
          issues.push({
            path: `${basePath}.options`,
            message: `Question must have between 2 and 5 options (found ${optionsLength}).`,
          });
        }
        rawQuestion.options.forEach((rawOpt, optIdx) => {
          if (typeof rawOpt !== 'string' || rawOpt.trim().length === 0) {
            issues.push({
              path: `${basePath}.options[${optIdx}]`,
              message: `Option ${optIdx} must be a non-empty string.`,
            });
          } else {
            normalizedOptions.push(rawOpt);
          }
        });
      }

      // correctIndex
      let correctIndex = -1;
      if (
        typeof rawQuestion.correctIndex !== 'number' ||
        !Number.isInteger(rawQuestion.correctIndex)
      ) {
        issues.push({
          path: `${basePath}.correctIndex`,
          message: 'correctIndex must be an integer.',
        });
      } else if (
        optionsLength > 0 &&
        (rawQuestion.correctIndex < 0 || rawQuestion.correctIndex >= optionsLength)
      ) {
        issues.push({
          path: `${basePath}.correctIndex`,
          message: `correctIndex ${rawQuestion.correctIndex} is out of bounds for ${optionsLength} options (expected 0..${optionsLength - 1}).`,
        });
      } else if (rawQuestion.correctIndex < 0) {
        issues.push({
          path: `${basePath}.correctIndex`,
          message: 'correctIndex must be greater than or equal to 0.',
        });
      } else {
        correctIndex = rawQuestion.correctIndex;
      }

      // explanation (optional)
      let explanation: string | undefined;
      if (rawQuestion.explanation !== undefined) {
        if (typeof rawQuestion.explanation !== 'string') {
          issues.push({
            path: `${basePath}.explanation`,
            message: 'explanation must be a string when provided.',
          });
        } else if (rawQuestion.explanation.trim().length > 0) {
          explanation = rawQuestion.explanation;
        }
      }

      // inline passage (optional)
      let inlinePassage: string | undefined;
      if (rawQuestion.passage !== undefined) {
        if (typeof rawQuestion.passage !== 'string') {
          issues.push({
            path: `${basePath}.passage`,
            message: 'passage must be a string when provided.',
          });
        } else if (rawQuestion.passage.trim().length > 0) {
          inlinePassage = rawQuestion.passage;
        }
      }

      // passageId (optional, must reference passages[])
      let passageId: string | undefined;
      if (rawQuestion.passageId !== undefined) {
        if (typeof rawQuestion.passageId !== 'string' || rawQuestion.passageId.trim().length === 0) {
          issues.push({
            path: `${basePath}.passageId`,
            message: 'passageId must be a non-empty string when provided.',
          });
        } else {
          const trimmedRef = rawQuestion.passageId.trim();
          if (!passageIds.has(trimmedRef)) {
            issues.push({
              path: `${basePath}.passageId`,
              message: `passageId "${trimmedRef}" does not match any entry in passages[].`,
            });
          } else {
            passageId = trimmedRef;
          }
        }
      }

      if (coercedId !== null) {
        const normalized: Question = {
          id: coercedId,
          subject,
          question: questionText,
          options: normalizedOptions,
          correctIndex,
        };
        if (explanation !== undefined) normalized.explanation = explanation;
        if (inlinePassage !== undefined) normalized.passage = inlinePassage;
        if (passageId !== undefined) normalized.passageId = passageId;
        normalizedQuestions.push(normalized);
      }
    });
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const exam: Exam = {
    examTitle,
    durationMinutes,
    negativeMark,
    questions: normalizedQuestions,
  };
  if (normalizedPassages && normalizedPassages.length > 0) {
    exam.passages = normalizedPassages;
  }

  return { ok: true, exam };
}

export function parseExamJson(rawInput: string): ParseExamResult {
  const cleaned = stripCodeFences(rawInput);
  if (cleaned.length === 0) {
    return {
      ok: false,
      issues: [{ path: 'root', message: 'Exam JSON input is empty.' }],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown syntax error';
    return {
      ok: false,
      issues: [{ path: 'root', message: `Invalid JSON syntax: ${detail}` }],
    };
  }

  return validateExamData(parsed);
}

/**
 * Strips correctIndex and explanation from an Exam to enforce Answer Isolation
 * while an Attempt is in progress.
 */
export function stripAnswerSecrets(exam: Exam): AttemptExam {
  const safeQuestions = exam.questions.map((question) => {
    const { correctIndex: _c, explanation: _e, ...safeQuestion } = question;
    return {
      ...safeQuestion,
      options: [...safeQuestion.options],
    };
  });

  return {
    examTitle: exam.examTitle,
    durationMinutes: exam.durationMinutes,
    negativeMark: exam.negativeMark,
    ...(exam.passages ? { passages: exam.passages.map((p) => ({ ...p })) } : {}),
    questions: safeQuestions,
  };
}
