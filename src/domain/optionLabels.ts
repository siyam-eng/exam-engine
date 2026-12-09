import type { OptionLabelStyle, Question } from './types';

export const BANGLA_OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ', 'ঙ'] as const;
export const LATIN_OPTION_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;

const BANGLA_UNICODE_RE = /[\u0980-\u09FF]/;

export type QuestionLabelSource = Pick<Question, 'question' | 'options' | 'subject'>;

export function containsBangla(text: string): boolean {
  return BANGLA_UNICODE_RE.test(text);
}

export function isBanglaQuestion(question: QuestionLabelSource): boolean {
  if (containsBangla(question.question)) return true;
  if (containsBangla(question.subject)) return true;
  return question.options.some((opt) => containsBangla(opt));
}

export function getOptionLabels(
  question: QuestionLabelSource,
  style: OptionLabelStyle = 'auto',
): readonly string[] {
  if (style === 'bangla') return BANGLA_OPTION_LABELS;
  if (style === 'latin') return LATIN_OPTION_LABELS;
  return isBanglaQuestion(question) ? BANGLA_OPTION_LABELS : LATIN_OPTION_LABELS;
}

export function getOptionLabel(
  index: number,
  question: QuestionLabelSource,
  style: OptionLabelStyle = 'auto',
): string {
  const labels = getOptionLabels(question, style);
  return labels[index] ?? String(index + 1);
}
