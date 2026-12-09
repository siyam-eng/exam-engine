import { useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenText,
  CheckCircle2,
  Clock,
  Flag,
  FolderOpen,
  Lightbulb,
  MinusCircle,
  RefreshCw,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import { getOptionLabel } from '../domain/optionLabels';
import { formatMMSS } from '../domain/timer';
import type { HistoryEntry, Passage, Question } from '../domain/types';
import { RichText } from '../components/RichText';
import { formatAccuracy, formatScore, formatTimestamp } from '../utils/format';

export interface ResultViewProps {
  entry: HistoryEntry;
  historySaveWarning?: string | null;
  onRetakeExam: (entry: HistoryEntry) => void;
  onPracticeWrongUnanswered: (entry: HistoryEntry) => void;
  onLoadNewExam: () => void;
}

type ReviewFilter = 'all' | 'wrong' | 'unanswered' | 'flagged' | 'correct';

type QuestionStatus = 'correct' | 'wrong' | 'unanswered';

function getQuestionStatus(
  question: Question,
  answers: Record<number, number>,
): QuestionStatus {
  const selected = answers[question.id];
  if (selected === undefined) return 'unanswered';
  return selected === question.correctIndex ? 'correct' : 'wrong';
}

export function ResultView({
  entry,
  historySaveWarning,
  onRetakeExam,
  onPracticeWrongUnanswered,
  onLoadNewExam,
}: ResultViewProps) {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const subjectTableHeadingId = useId();

  const { exam, answers, flaggedIds, result, overrides, timeTakenSeconds } = entry;
  const optionLabelStyle = overrides.optionLabelStyle ?? 'auto';
  const flaggedSet = useMemo(() => new Set(flaggedIds), [flaggedIds]);

  const passageById = useMemo(() => {
    const map = new Map<string, Passage>();
    for (const passage of exam.passages ?? []) {
      map.set(passage.id, passage);
    }
    return map;
  }, [exam.passages]);

  const reviewedItems = useMemo(
    () =>
      exam.questions.map((question, idx) => ({
        question,
        displayIndex: idx + 1,
        selected: answers[question.id],
        status: getQuestionStatus(question, answers),
        isFlagged: flaggedSet.has(question.id),
      })),
    [exam.questions, answers, flaggedSet],
  );

  const filterCounts = useMemo(
    () => ({
      all: reviewedItems.length,
      wrong: result.wrong,
      unanswered: result.unanswered,
      flagged: reviewedItems.filter((item) => item.isFlagged).length,
      correct: result.correct,
    }),
    [reviewedItems, result.wrong, result.unanswered, result.correct],
  );

  const filteredItems = useMemo(() => {
    switch (filter) {
      case 'wrong':
        return reviewedItems.filter((item) => item.status === 'wrong');
      case 'unanswered':
        return reviewedItems.filter((item) => item.status === 'unanswered');
      case 'flagged':
        return reviewedItems.filter((item) => item.isFlagged);
      case 'correct':
        return reviewedItems.filter((item) => item.status === 'correct');
      case 'all':
      default:
        return reviewedItems;
    }
  }, [reviewedItems, filter]);

  const wrongAndUnansweredCount = result.wrong + result.unanswered;

  const filterTabs: Array<{ id: ReviewFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: filterCounts.all },
    { id: 'wrong', label: 'Wrong', count: filterCounts.wrong },
    { id: 'unanswered', label: 'Unanswered', count: filterCounts.unanswered },
    { id: 'flagged', label: 'Flagged', count: filterCounts.flagged },
    { id: 'correct', label: 'Correct', count: filterCounts.correct },
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-14 text-[#0f172a]">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                Attempt Result
              </span>
              {entry.isRetryAttempt && (
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Retry Attempt
                </span>
              )}
              <span className="text-xs text-slate-500">
                Submitted {formatTimestamp(entry.submittedAt)}
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {exam.examTitle}
            </h1>
            <p className="text-xs text-slate-600 tabular-nums">
              Duration limit: {overrides.durationMinutes} min · Negative Mark:{' '}
              {overrides.negativeMark > 0 ? `-${overrides.negativeMark}` : '0'}
            </p>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRetakeExam(entry)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retake Exam
            </button>

            {wrongAndUnansweredCount > 0 && (
              <button
                type="button"
                onClick={() => onPracticeWrongUnanswered(entry)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Practice Wrong &amp; Unanswered ({wrongAndUnansweredCount})
              </button>
            )}

            <button
              type="button"
              onClick={onLoadNewExam}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <FolderOpen className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Load New Exam
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
        {/* Auto-submit Banner */}
        {entry.autoSubmittedReason && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-950"
          >
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <strong className="font-semibold">Time expired — Attempt auto-submitted.</strong>{' '}
              {entry.autoSubmittedReason === 'expired-on-reload'
                ? 'The wall-clock Deadline passed while you were away, so your saved Answers were graded automatically.'
                : 'Your saved Answers were submitted automatically when the timer reached 00:00.'}
            </div>
          </div>
        )}

        {/* Non-blocking History Save Warning */}
        {historySaveWarning && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs text-slate-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{historySaveWarning}</span>
          </div>
        )}

        {/* Score Summary Cards */}
        <section aria-label="Score Summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-2xs sm:col-span-2 lg:col-span-2">
            <div className="text-xs font-medium text-slate-600">Net Score</div>
            <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-3xl font-bold tracking-tight text-indigo-800">
                {formatScore(result.netScore)}
              </span>
              <span className="text-base font-medium text-slate-500">/ {result.total}</span>
            </div>
            {result.negativeMarksDeducted > 0 && (
              <p className="mt-1 text-xs text-rose-700 tabular-nums">
                -{formatScore(result.negativeMarksDeducted)} deducted for Wrong Answers
              </p>
            )}
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Correct
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {result.correct}
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Wrong
            </div>
            <div className="mt-1 text-2xl font-bold text-rose-700 tabular-nums">
              {result.wrong}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Unanswered
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-800 tabular-nums">
              {result.unanswered}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Target className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                Accuracy
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatMMSS(timeTakenSeconds)}
              </span>
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {formatAccuracy(result.accuracy)}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {result.attempted} attempted
            </p>
          </div>
        </section>

        {/* Subject-wise Breakdown Table */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 id={subjectTableHeadingId} className="text-base font-semibold text-slate-900">
              Subject-wise Breakdown
            </h2>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby={subjectTableHeadingId}
            className="subject-table-wrapper focus-visible:outline-2 focus-visible:outline-indigo-600"
          >
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th scope="col" className="px-5 py-3">
                    Subject
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Total
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Attempted
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Correct
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Wrong
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Negative Deducted
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Net Score
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {result.bySubject.map((row) => (
                  <tr key={row.subject} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-5 py-3 font-semibold text-slate-900">
                      {row.subject}
                    </th>
                    <td className="px-3 py-3 text-right text-slate-700">{row.total}</td>
                    <td className="px-3 py-3 text-right text-slate-700">{row.attempted}</td>
                    <td className="px-3 py-3 text-right font-medium text-emerald-700">
                      {row.correct}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-rose-700">
                      {row.wrong}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-600">
                      {row.negativeMarksDeducted > 0
                        ? `-${formatScore(row.negativeMarksDeducted)}`
                        : '0'}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-slate-900">
                      {formatScore(row.netScore)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Detailed Question Review */}
        <section aria-label="Detailed Question Review" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Detailed Question Review
            </h2>

            {/* Filter Pills */}
            <div
              role="group"
              aria-label="Filter reviewed Questions"
              className="flex flex-wrap items-center gap-1.5"
            >
              {filterTabs.map((tab) => {
                const isActive = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                      isActive
                        ? 'border-indigo-700 bg-indigo-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-indigo-600 text-indigo-100'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No Questions match the “{filterTabs.find((t) => t.id === filter)?.label}” filter.
              </p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Show All Questions
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredItems.map(({ question, displayIndex, selected, status, isFlagged }) => {
                const sharedPassage = question.passageId
                  ? passageById.get(question.passageId)
                  : undefined;

                const statusBadge =
                  status === 'correct'
                    ? {
                        label: 'Correct',
                        className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                      }
                    : status === 'wrong'
                      ? {
                          label: 'Wrong',
                          className: 'border-rose-200 bg-rose-50 text-rose-800',
                        }
                      : {
                          label: 'Unanswered',
                          className: 'border-slate-200 bg-slate-100 text-slate-700',
                        };

                return (
                  <article
                    key={question.id}
                    aria-label={`Review Question ${displayIndex}`}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6"
                  >
                    {/* Header badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                          Q{displayIndex}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {question.subject}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                        {isFlagged && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            <Flag className="h-3 w-3 fill-amber-500 text-amber-600" aria-hidden="true" />
                            Flagged
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Passage context (shared or standalone) */}
                    {sharedPassage && (
                      <div className="mt-4 rounded-lg border border-indigo-100 border-l-4 border-l-indigo-500 bg-slate-50/80 px-4 py-3 text-sm leading-relaxed text-slate-800">
                        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
                          <BookOpenText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{sharedPassage.title ?? 'Reading Passage'}</span>
                        </div>
                        <RichText text={sharedPassage.text} />
                      </div>
                    )}

                    {question.passage && (
                      <div className="mt-4 rounded-lg border border-slate-200 border-l-4 border-l-indigo-500 bg-slate-50/80 px-4 py-3 text-sm leading-relaxed text-slate-800">
                        <RichText text={question.passage} />
                      </div>
                    )}

                    {/* Question text */}
                    <div className="mt-3.5 text-base font-medium leading-relaxed text-slate-900 max-w-[68ch]">
                      <RichText text={question.question} />
                    </div>

                    {/* Reviewed Options */}
                    <ul className="mt-4 space-y-2">
                      {question.options.map((optText, optIdx) => {
                        const label = getOptionLabel(optIdx, question, optionLabelStyle);
                        const isCorrectOpt = optIdx === question.correctIndex;
                        const isUserChoice = selected === optIdx;
                        const isWrongChoice = isUserChoice && !isCorrectOpt;

                        let rowStyle = 'border-slate-200 bg-white text-slate-700';
                        let badgeStyle = 'border-slate-300 bg-slate-50 text-slate-700';

                        if (isCorrectOpt) {
                          rowStyle = 'border-emerald-300 bg-emerald-50/80 text-emerald-950';
                          badgeStyle = 'border-emerald-600 bg-emerald-600 text-white';
                        } else if (isWrongChoice) {
                          rowStyle = 'border-rose-300 bg-rose-50/80 text-rose-950';
                          badgeStyle = 'border-rose-600 bg-rose-600 text-white';
                        }

                        return (
                          <li
                            key={optIdx}
                            className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed ${rowStyle}`}
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-3">
                              <span
                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${badgeStyle}`}
                              >
                                {label}
                              </span>
                              <span className="min-w-0 flex-1">
                                <RichText text={optText} />
                              </span>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              {isCorrectOpt && (
                                <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                                  Correct
                                </span>
                              )}
                              {isUserChoice && (
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                    isWrongChoice
                                      ? 'border-rose-300 bg-rose-100 text-rose-900'
                                      : 'border-emerald-300 bg-white text-emerald-900'
                                  }`}
                                >
                                  Your Answer
                                </span>
                              )}
                              {isWrongChoice && (
                                <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                                  Wrong
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>

                    {/* Explanation Box (only when present) */}
                    {question.explanation && question.explanation.trim().length > 0 && (
                      <div className="mt-4 rounded-lg border border-indigo-200/80 bg-indigo-50/50 px-4 py-3 text-sm leading-relaxed text-slate-800">
                        <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                          <Lightbulb className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                          Explanation
                        </div>
                        <RichText text={question.explanation} />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
