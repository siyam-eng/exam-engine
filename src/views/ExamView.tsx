import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  Clock,
  Eraser,
  Flag,
  LayoutGrid,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { getOptionLabel } from '../domain/optionLabels';
import {
  formatMMSS,
  getRemainingSeconds,
  isExpired,
  isWarningWindow,
} from '../domain/timer';
import type {
  AttemptExam,
  AttemptQuestion,
  OptionLabelStyle,
  Passage,
} from '../domain/types';
import { ModalDialog } from '../components/ModalDialog';
import { RichText } from '../components/RichText';

export interface ExamViewProps {
  /** Strictly answer-isolated Exam (stripAnswerSecrets) — never contains correctIndex or explanation. */
  exam: AttemptExam;
  durationMinutes: number;
  negativeMark: number;
  endsAt: number;
  answers: Record<number, number>;
  flaggedIds: number[];
  optionLabelStyle: OptionLabelStyle;
  isRetryAttempt?: boolean;
  onSelectAnswer: (questionId: number, optionIndex: number) => void;
  onClearAnswer: (questionId: number) => void;
  onToggleFlag: (questionId: number) => void;
  onChangeOptionLabelStyle: (style: OptionLabelStyle) => void;
  onSubmit: () => void;
  onExpire: () => void;
  onDiscard: () => void;
}

type VisibleBlock =
  | {
      type: 'passage-group';
      key: string;
      passage: Passage;
      items: Array<{ question: AttemptQuestion; displayIndex: number }>;
    }
  | {
      type: 'single';
      key: string;
      item: { question: AttemptQuestion; displayIndex: number };
    };

const LABEL_STYLE_OPTIONS: Array<{ value: OptionLabelStyle; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'bangla', label: 'ক-ঘ' },
  { value: 'latin', label: 'A-D' },
];

export function ExamView({
  exam,
  durationMinutes,
  negativeMark,
  endsAt,
  answers,
  flaggedIds,
  optionLabelStyle,
  isRetryAttempt,
  onSelectAnswer,
  onClearAnswer,
  onToggleFlag,
  onChangeOptionLabelStyle,
  onSubmit,
  onExpire,
  onDiscard,
}: ExamViewProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    getRemainingSeconds(endsAt, Date.now()),
  );
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [discardModalOpen, setDiscardModalOpen] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [pendingScrollId, setPendingScrollId] = useState<number | null>(null);

  const hasExpiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  // Wall-clock countdown driven by endsAt (ADR-0002)
  useEffect(() => {
    hasExpiredRef.current = false;

    const syncClock = () => {
      const now = Date.now();
      const nextRemaining = getRemainingSeconds(endsAt, now);
      setRemainingSeconds(nextRemaining);

      if (isExpired(endsAt, now) && !hasExpiredRef.current) {
        hasExpiredRef.current = true;
        onExpireRef.current();
      }
    };

    syncClock();
    const timerId = window.setInterval(syncClock, 500);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [endsAt]);

  // Smooth scroll after cross-subject tab switch
  useEffect(() => {
    if (pendingScrollId === null) return;
    const target = document.getElementById(`question-${pendingScrollId}`);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setPendingScrollId(null);
  }, [pendingScrollId, selectedSubject]);

  // Dismiss mobile palette drawer on Escape
  useEffect(() => {
    if (!mobilePaletteOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobilePaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobilePaletteOpen]);

  const flaggedSet = useMemo(() => new Set(flaggedIds), [flaggedIds]);

  const passageById = useMemo(() => {
    const map = new Map<string, Passage>();
    for (const passage of exam.passages ?? []) {
      map.set(passage.id, passage);
    }
    return map;
  }, [exam.passages]);

  const subjectTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const question of exam.questions) {
      counts.set(question.subject, (counts.get(question.subject) ?? 0) + 1);
    }
    return [
      { subject: 'All', count: exam.questions.length },
      ...Array.from(counts.entries()).map(([subject, count]) => ({ subject, count })),
    ];
  }, [exam.questions]);

  const indexedQuestions = useMemo(
    () =>
      exam.questions.map((question, idx) => ({
        question,
        displayIndex: idx + 1,
      })),
    [exam.questions],
  );

  const visibleItems = useMemo(() => {
    if (selectedSubject === 'All') return indexedQuestions;
    return indexedQuestions.filter((item) => item.question.subject === selectedSubject);
  }, [indexedQuestions, selectedSubject]);

  // Group consecutive visible Questions that share the same passageId
  const visibleBlocks = useMemo<VisibleBlock[]>(() => {
    const blocks: VisibleBlock[] = [];

    for (const item of visibleItems) {
      const passageId = item.question.passageId;
      const sharedPassage = passageId ? passageById.get(passageId) : undefined;

      if (sharedPassage) {
        const prev = blocks[blocks.length - 1];
        if (prev && prev.type === 'passage-group' && prev.passage.id === sharedPassage.id) {
          prev.items.push(item);
        } else {
          blocks.push({
            type: 'passage-group',
            key: `pg-${sharedPassage.id}-${item.question.id}`,
            passage: sharedPassage,
            items: [item],
          });
        }
      } else {
        blocks.push({
          type: 'single',
          key: `q-${item.question.id}`,
          item,
        });
      }
    }

    return blocks;
  }, [visibleItems, passageById]);

  const totalCount = exam.questions.length;
  const answeredCount = useMemo(
    () =>
      exam.questions.reduce(
        (acc, q) => (answers[q.id] !== undefined ? acc + 1 : acc),
        0,
      ),
    [exam.questions, answers],
  );
  const unansweredCount = totalCount - answeredCount;
  const flaggedCount = flaggedIds.length;
  const inWarning = isWarningWindow(remainingSeconds, durationMinutes);
  const isCritical = remainingSeconds <= 60;

  function handleJumpToQuestion(question: AttemptQuestion) {
    setMobilePaletteOpen(false);
    if (selectedSubject !== 'All' && question.subject !== selectedSubject) {
      setSelectedSubject('All');
    }
    setPendingScrollId(question.id);
  }

  function renderQuestionCard(item: { question: AttemptQuestion; displayIndex: number }) {
    const { question, displayIndex } = item;
    const selectedOption = answers[question.id];
    const isAnswered = selectedOption !== undefined;
    const isFlagged = flaggedSet.has(question.id);

    return (
      <article
        key={question.id}
        id={`question-${question.id}`}
        aria-label={`Question ${displayIndex}`}
        className={`scroll-mt-36 rounded-xl border bg-white p-4 shadow-2xs transition-colors sm:p-6 ${
          isFlagged
            ? 'border-amber-300 ring-1 ring-amber-200/70'
            : isAnswered
              ? 'border-emerald-200'
              : 'border-slate-200'
        }`}
      >
        {/* Question Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
              Q{displayIndex}
            </span>
            {question.id !== displayIndex && (
              <span className="text-xs text-slate-500 tabular-nums">
                (Orig. #{question.id})
              </span>
            )}
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {question.subject}
            </span>
          </div>

          <button
            type="button"
            aria-pressed={isFlagged}
            onClick={() => onToggleFlag(question.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              isFlagged
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Flag
              className={`h-3.5 w-3.5 ${isFlagged ? 'fill-amber-500 text-amber-600' : ''}`}
              aria-hidden="true"
            />
            {isFlagged ? 'Flagged' : 'Flag'}
          </button>
        </div>

        {/* Standalone inline Passage */}
        {question.passage && (
          <div className="mt-4 rounded-lg border border-slate-200 border-l-4 border-l-indigo-500 bg-slate-50/80 px-4 py-3 text-sm leading-relaxed text-slate-800">
            <RichText text={question.passage} />
          </div>
        )}

        {/* Question Prompt */}
        <div className="mt-3.5 text-base font-medium leading-relaxed text-slate-900 max-w-[68ch]">
          <RichText text={question.question} />
        </div>

        {/* Options */}
        <div
          role="group"
          aria-label={`Options for Question ${displayIndex}`}
          className="mt-4 space-y-2.5"
        >
          {question.options.map((optionText, optIdx) => {
            const label = getOptionLabel(optIdx, question, optionLabelStyle);
            const isSelected = selectedOption === optIdx;
            return (
              <button
                key={optIdx}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectAnswer(question.id, optIdx)}
                className={`flex w-full items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/75 text-slate-950 ring-1 ring-indigo-600/20'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50/80'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                    isSelected
                      ? 'border-indigo-700 bg-indigo-700 text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-700'
                  }`}
                >
                  {label}
                </span>
                <span className="min-w-0 flex-1 text-sm leading-relaxed sm:text-[15px]">
                  <span className="sr-only">Option {label}: </span>
                  <RichText text={optionText} />
                </span>
              </button>
            );
          })}
        </div>

        {/* Clear Selection Footer */}
        {isAnswered && (
          <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Answered
            </span>
            <button
              type="button"
              onClick={() => onClearAnswer(question.id)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Selection
            </button>
          </div>
        )}
      </article>
    );
  }

  function renderPaletteGrid() {
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-white" />
            Unanswered ({unansweredCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Answered ({answeredCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border-2 border-amber-500 bg-amber-100" />
            Flagged ({flaggedCount})
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {indexedQuestions.map(({ question, displayIndex }) => {
            const isAnswered = answers[question.id] !== undefined;
            const isFlagged = flaggedSet.has(question.id);

            let statusText = 'Unanswered';
            let buttonStyle =
              'border-slate-300 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-700';

            if (isAnswered && isFlagged) {
              statusText = 'Answered and Flagged';
              buttonStyle =
                'border-amber-500 bg-emerald-600 text-white ring-2 ring-amber-400/70 hover:bg-emerald-700';
            } else if (isAnswered) {
              statusText = 'Answered';
              buttonStyle =
                'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700';
            } else if (isFlagged) {
              statusText = 'Flagged';
              buttonStyle =
                'border-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100';
            }

            return (
              <button
                key={question.id}
                type="button"
                onClick={() => handleJumpToQuestion(question)}
                aria-label={`Question ${displayIndex} (${question.subject}) — ${statusText}`}
                className={`relative flex h-9 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${buttonStyle}`}
              >
                {displayIndex}
                {isFlagged && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-24 text-[#0f172a] lg:pb-12">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Title + meta */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {exam.examTitle}
                </h1>
                {isRetryAttempt && (
                  <span className="hidden shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 sm:inline-flex">
                    Retry
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 tabular-nums">
                <span>
                  Answered: <strong className="font-semibold text-slate-900">{answeredCount}</strong> / {totalCount}
                </span>
                <span>
                  Negative Mark:{' '}
                  <strong className="font-semibold text-slate-900">
                    {negativeMark > 0 ? `-${negativeMark}` : '0'}
                  </strong>
                </span>
              </div>
            </div>

            {/* Timer + Controls */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* Countdown Timer */}
              <div
                role="timer"
                aria-label="Time remaining"
                aria-live="off"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold tabular-nums ${
                  isCritical
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : inWarning
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-slate-50 text-slate-900'
                }`}
              >
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formatMMSS(remainingSeconds)}</span>
              </div>

              {/* Option Label Style Selector */}
              <div
                role="group"
                aria-label="Option label style"
                className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
              >
                {LABEL_STYLE_OPTIONS.map((opt) => {
                  const active = optionLabelStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeOptionLabelStyle(opt.value)}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Discard Attempt */}
              <button
                type="button"
                onClick={() => setDiscardModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Discard</span>
              </button>

              {/* Submit Exam */}
              <button
                type="button"
                onClick={() => setSubmitModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:px-4 sm:py-2 sm:text-sm"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Submit Exam
              </button>
            </div>
          </div>

          {/* Subject Filter Tabs */}
          {subjectTabs.length > 2 && (
            <div
              role="tablist"
              aria-label="Filter Questions by Subject"
              className="mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5"
            >
              {subjectTabs.map((tab) => {
                const isActive = selectedSubject === tab.subject;
                return (
                  <button
                    key={tab.subject}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedSubject(tab.subject)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                      isActive
                        ? 'bg-indigo-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    <span>{tab.subject}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.25 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-indigo-600 text-indigo-100'
                          : 'bg-white text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        {/* Scrollable Question List */}
        <main className="space-y-5">
          {visibleBlocks.map((block) => {
            if (block.type === 'single') {
              return renderQuestionCard(block.item);
            }

            return (
              <section
                key={block.key}
                aria-label={block.passage.title ?? 'Reading Passage'}
                className="space-y-4 rounded-2xl border border-slate-200 bg-slate-100/60 p-3.5 sm:p-5"
              >
                <div className="rounded-xl border border-indigo-200/80 border-l-4 border-l-indigo-600 bg-white p-4 sm:p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800">
                    <BookOpenText className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{block.passage.title ?? 'Reading Passage'}</span>
                  </div>
                  <div className="mt-2.5 text-sm leading-relaxed text-slate-800 max-w-[68ch] sm:text-[15px]">
                    <RichText text={block.passage.text} />
                  </div>
                </div>

                <div className="space-y-4">
                  {block.items.map((item) => renderQuestionCard(item))}
                </div>
              </section>
            );
          })}
        </main>

        {/* Desktop Sticky Question Palette */}
        <aside
          aria-label="Question Navigation Palette"
          className="hidden rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:sticky lg:top-28 lg:flex lg:max-h-[calc(100vh-8rem)] lg:flex-col"
        >
          <div className="mb-3 flex shrink-0 items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <LayoutGrid className="h-4 w-4 text-indigo-700" aria-hidden="true" />
              Question Palette
            </h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {answeredCount}/{totalCount}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
            {renderPaletteGrid()}
          </div>
        </aside>
      </div>

      {/* Mobile Palette Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-xs lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="text-xs text-slate-700 tabular-nums">
            <span className="font-semibold text-emerald-700">{answeredCount}</span> answered ·{' '}
            <span className="font-semibold text-amber-700">{flaggedCount}</span> flagged
          </div>
          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
            Question Palette
          </button>
        </div>
      </div>

      {/* Mobile Palette Drawer */}
      {mobilePaletteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Question Navigation Palette"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobilePaletteOpen(false);
            }
          }}
          className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/45 backdrop-blur-[1px] lg:hidden"
        >
          <div className="max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-slate-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Question Palette</h2>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Close Question Palette"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderPaletteGrid()}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      <ModalDialog
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        title="Submit Exam now?"
        description="Once submitted, your Answers are locked and your Net Score and Explanations will be shown."
        footer={
          <>
            <button
              type="button"
              autoFocus
              onClick={() => setSubmitModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Continue Exam
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitModalOpen(false);
                onSubmit();
              }}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
            >
              Confirm Submit
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-700">
          <dl className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-center tabular-nums">
            <div>
              <dt className="text-xs text-slate-500">Answered</dt>
              <dd className="mt-0.5 text-base font-bold text-emerald-700">{answeredCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Unanswered</dt>
              <dd className="mt-0.5 text-base font-bold text-slate-900">{unansweredCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Flagged</dt>
              <dd className="mt-0.5 text-base font-bold text-amber-700">{flaggedCount}</dd>
            </div>
          </dl>

          {(unansweredCount > 0 || flaggedCount > 0) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                You still have{' '}
                {unansweredCount > 0 && (
                  <strong className="font-semibold">
                    {unansweredCount} Unanswered{' '}
                    {unansweredCount === 1 ? 'Question' : 'Questions'}
                  </strong>
                )}
                {unansweredCount > 0 && flaggedCount > 0 ? ' and ' : ''}
                {flaggedCount > 0 && (
                  <strong className="font-semibold">
                    {flaggedCount} Flagged{' '}
                    {flaggedCount === 1 ? 'Question' : 'Questions'}
                  </strong>
                )}
                .
              </span>
            </div>
          )}
        </div>
      </ModalDialog>

      {/* Discard Attempt Confirmation Modal */}
      <ModalDialog
        open={discardModalOpen}
        onClose={() => setDiscardModalOpen(false)}
        title="Discard this Attempt?"
        description="Your current Answers and timer will be cleared without saving a History Entry."
        footer={
          <>
            <button
              type="button"
              autoFocus
              onClick={() => setDiscardModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Keep Working
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscardModalOpen(false);
                onDiscard();
              }}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Discard Attempt
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Use this if you started by mistake or want to pick another Exam. Discarded Attempts do not appear in Recent History.
        </p>
      </ModalDialog>
    </div>
  );
}
