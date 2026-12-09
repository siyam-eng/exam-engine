import { useEffect, useId, useMemo, useState } from 'react';
import { Info, Play } from 'lucide-react';
import type { Exam, ExamOverrides } from '../domain/types';
import { getSubjectCounts } from '../utils/format';
import { getSubjectBadgeClass } from '../utils/subjects';
import { ModalDialog } from './ModalDialog';

export interface StagedExamState {
  exam: Exam;
  overrides: ExamOverrides;
  isRetryAttempt?: boolean;
}

export interface StartExamModalProps {
  stagedExam: StagedExamState | null;
  saveWarning?: string | null;
  onClose: () => void;
  onStartExam: (exam: Exam, overrides: ExamOverrides, isRetryAttempt?: boolean) => void;
}

export function StartExamModal({
  stagedExam,
  saveWarning,
  onClose,
  onStartExam,
}: StartExamModalProps) {
  const [durationInput, setDurationInput] = useState('');
  const [negativeMarkInput, setNegativeMarkInput] = useState('');

  const durationInputId = useId();
  const negativeMarkInputId = useId();
  const formId = useId();

  useEffect(() => {
    if (stagedExam) {
      setDurationInput(String(stagedExam.overrides.durationMinutes));
      setNegativeMarkInput(String(stagedExam.overrides.negativeMark));
    }
  }, [stagedExam]);

  const subjectBreakdown = useMemo(
    () => (stagedExam ? getSubjectCounts(stagedExam.exam.questions) : []),
    [stagedExam],
  );

  const parsedDuration = Number(durationInput);
  const isDurationValid =
    durationInput.trim() !== '' &&
    Number.isFinite(parsedDuration) &&
    Number.isInteger(parsedDuration) &&
    parsedDuration >= 1;

  const parsedNegativeMark = Number(negativeMarkInput);
  const isNegativeMarkValid =
    negativeMarkInput.trim() !== '' &&
    Number.isFinite(parsedNegativeMark) &&
    parsedNegativeMark >= 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stagedExam || !isDurationValid || !isNegativeMarkValid) return;
    onStartExam(
      stagedExam.exam,
      {
        ...stagedExam.overrides,
        durationMinutes: parsedDuration,
        negativeMark: parsedNegativeMark,
      },
      stagedExam.isRetryAttempt,
    );
  }

  return (
    <ModalDialog
      open={stagedExam !== null}
      onClose={onClose}
      title={stagedExam?.isRetryAttempt ? 'Start Retry Attempt' : 'Start Exam'}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={!isDurationValid || !isNegativeMarkValid}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Start Exam
          </button>
        </>
      }
    >
      {stagedExam && (
        <div className="space-y-4">
          {saveWarning && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{saveWarning}</span>
            </div>
          )}

          <div className="space-y-2">
            {stagedExam.isRetryAttempt && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Retry: Wrong &amp; Unanswered Questions
              </span>
            )}
            <h3 className="text-lg font-bold leading-snug text-slate-900">
              {stagedExam.exam.examTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 tabular-nums">
              <span>
                <strong className="font-semibold text-slate-900">
                  {stagedExam.exam.questions.length}
                </strong>{' '}
                {stagedExam.exam.questions.length === 1 ? 'Question' : 'Questions'}
              </span>
              {stagedExam.exam.passages && stagedExam.exam.passages.length > 0 && (
                <span>
                  <strong className="font-semibold text-slate-900">
                    {stagedExam.exam.passages.length}
                  </strong>{' '}
                  {stagedExam.exam.passages.length === 1 ? 'Passage' : 'Passages'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {subjectBreakdown.map(({ subject, count }) => (
              <span
                key={subject}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums ${getSubjectBadgeClass(subject)}`}
              >
                <span>{subject}</span>
                <span className="font-semibold">{count}</span>
              </span>
            ))}
          </div>

          <form
            id={formId}
            onSubmit={handleSubmit}
            className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor={durationInputId}
                className="block text-sm font-medium text-slate-800"
              >
                Duration (minutes)
              </label>
              <input
                id={durationInputId}
                type="number"
                min={1}
                step={1}
                value={durationInput}
                onChange={(e) => setDurationInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              {!isDurationValid ? (
                <p className="mt-1 text-xs text-rose-600">
                  Enter a whole number of minutes (at least 1).
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  Sets the wall-clock Deadline for this Attempt.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={negativeMarkInputId}
                className="block text-sm font-medium text-slate-800"
              >
                Negative Mark per Wrong Answer
              </label>
              <input
                id={negativeMarkInputId}
                type="number"
                min={0}
                step="any"
                value={negativeMarkInput}
                onChange={(e) => setNegativeMarkInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              {!isNegativeMarkValid ? (
                <p className="mt-1 text-xs text-rose-600">
                  Enter 0 or a positive Negative Mark (e.g. 0.25).
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  Set to 0 to disable Negative Marking.
                </p>
              )}
            </div>
          </form>
        </div>
      )}
    </ModalDialog>
  );
}
