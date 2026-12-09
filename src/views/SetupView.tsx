import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  Eye,
  FileText,
  History,
  Info,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getFocusExams } from '../data/focusExams';
import type {
  Exam,
  ExamOverrides,
  HistoryEntry,
  SavedCustomExam,
  ValidationIssue,
} from '../domain/types';
import { AddExamModal } from '../components/AddExamModal';
import { ExtractionPromptModal } from '../components/ExtractionPromptModal';
import { ModalDialog } from '../components/ModalDialog';
import { StartExamModal, type StagedExamState } from '../components/StartExamModal';
import {
  formatAccuracy,
  formatScore,
  formatTimestamp,
  getSubjectCounts,
} from '../utils/format';
import { getSubjectBadgeClass } from '../utils/subjects';
import { formatMMSS } from '../domain/timer';

export type { StagedExamState };

export interface SetupViewProps {
  stagedExam: StagedExamState | null;
  onStageExam: (staged: StagedExamState | null) => void;
  onStartExam: (exam: Exam, overrides: ExamOverrides, isRetryAttempt?: boolean) => void;
  customExams: SavedCustomExam[];
  customExamsLoading: boolean;
  customExamSaveWarning?: string | null;
  onImportCustomExam: (exam: Exam) => Promise<void>;
  onDeleteCustomExam: (id: string) => Promise<void> | void;
  onSelectFocusExam: (slug: string) => Promise<ValidationIssue[]>;
  historyEntries: HistoryEntry[];
  historyAvailable: boolean;
  historyLoading: boolean;
  historyError?: string;
  onReviewHistory: (entry: HistoryEntry) => void;
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
}

type HomeTab = 'exams' | 'history';

interface ExamCardItem {
  key: string;
  kind: 'focus' | 'custom';
  title: string;
  subjects: string[];
  questionCount?: number;
  durationMinutes?: number;
  passageCount?: number;
  focusSlug?: string;
  customEntry?: SavedCustomExam;
}

const CANONICAL_FILTER_ORDER = ['Bangla', 'English', 'General Knowledge'];

export function SetupView({
  stagedExam,
  onStageExam,
  onStartExam,
  customExams,
  customExamsLoading,
  customExamSaveWarning,
  onImportCustomExam,
  onDeleteCustomExam,
  onSelectFocusExam,
  historyEntries,
  historyAvailable,
  historyLoading,
  historyError,
  onReviewHistory,
  onDeleteHistory,
  onClearHistory,
}: SetupViewProps) {
  const focusExams = useMemo(() => getFocusExams(), []);

  const [activeTab, setActiveTab] = useState<HomeTab>('exams');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);

  const [addExamModalOpen, setAddExamModalOpen] = useState(false);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [clearHistoryConfirmOpen, setClearHistoryConfirmOpen] = useState(false);
  const [pendingDeleteCustomExam, setPendingDeleteCustomExam] =
    useState<SavedCustomExam | null>(null);

  const allExamCards = useMemo<ExamCardItem[]>(() => {
    const customCards: ExamCardItem[] = customExams.map((entry) => ({
      key: `custom:${entry.id}`,
      kind: 'custom',
      title: entry.exam.examTitle,
      subjects: getSubjectCounts(entry.exam.questions).map((s) => s.subject),
      questionCount: entry.exam.questions.length,
      durationMinutes: entry.exam.durationMinutes,
      passageCount: entry.exam.passages?.length ?? 0,
      customEntry: entry,
    }));

    const focusCards: ExamCardItem[] = focusExams.map((meta) => ({
      key: `focus:${meta.slug}`,
      kind: 'focus',
      title: meta.label,
      subjects: meta.subjects.length > 0 ? meta.subjects : [meta.subjectGroup],
      questionCount: meta.questionCount,
      durationMinutes: meta.durationMinutes,
      passageCount: meta.passageCount,
      focusSlug: meta.slug,
    }));

    return [...customCards, ...focusCards];
  }, [customExams, focusExams]);

  const filterPills = useMemo(() => {
    const discoveredSubjects = new Set<string>(CANONICAL_FILTER_ORDER);
    for (const card of allExamCards) {
      for (const subject of card.subjects) {
        discoveredSubjects.add(subject);
      }
    }

    const orderedSubjects = Array.from(discoveredSubjects).sort((a, b) => {
      const idxA = CANONICAL_FILTER_ORDER.indexOf(a);
      const idxB = CANONICAL_FILTER_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    const pills: Array<{ id: string; label: string; count: number }> = [
      { id: 'All', label: 'All', count: allExamCards.length },
    ];

    for (const subject of orderedSubjects) {
      const count = allExamCards.filter((card) =>
        card.subjects.includes(subject),
      ).length;
      if (count > 0) {
        pills.push({ id: subject, label: subject, count });
      }
    }

    if (customExams.length > 0) {
      pills.push({ id: '__custom__', label: 'Custom', count: customExams.length });
    }

    return pills;
  }, [allExamCards, customExams.length]);

  const effectiveFilter = filterPills.some((p) => p.id === subjectFilter)
    ? subjectFilter
    : 'All';

  const visibleExamCards = useMemo(() => {
    if (effectiveFilter === 'All') return allExamCards;
    if (effectiveFilter === '__custom__') {
      return allExamCards.filter((card) => card.kind === 'custom');
    }
    return allExamCards.filter((card) => card.subjects.includes(effectiveFilter));
  }, [allExamCards, effectiveFilter]);

  function stageExam(exam: Exam, overrides?: Partial<ExamOverrides>, isRetry = false) {
    setValidationIssues([]);
    onStageExam({
      exam,
      overrides: {
        durationMinutes: overrides?.durationMinutes ?? exam.durationMinutes,
        negativeMark: overrides?.negativeMark ?? exam.negativeMark,
        ...(overrides?.optionLabelStyle
          ? { optionLabelStyle: overrides.optionLabelStyle }
          : {}),
      },
      isRetryAttempt: isRetry,
    });
  }

  async function handleCardClick(card: ExamCardItem) {
    if (card.kind === 'custom' && card.customEntry) {
      stageExam(card.customEntry.exam);
      return;
    }

    if (card.kind === 'focus' && card.focusSlug) {
      setLoadingSlug(card.focusSlug);
      setValidationIssues([]);
      try {
        const issues = await onSelectFocusExam(card.focusSlug);
        if (issues.length > 0) {
          setValidationIssues(issues);
        }
      } finally {
        setLoadingSlug(null);
      }
    }
  }

  async function handleModalImportExam(exam: Exam) {
    await onImportCustomExam(exam);
    setAddExamModalOpen(false);
    setActiveTab('exams');
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#0f172a]">
      {/* Sticky Top Menu Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Exam Engine
              </h1>
              <p className="text-xs text-slate-500">DU B-Unit MCQ Practice</p>
            </div>

            <nav aria-label="Main sections">
              <div
                role="tablist"
                aria-label="Workspace sections"
                className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'exams'}
                  onClick={() => setActiveTab('exams')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    activeTab === 'exams'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Exams
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'history'}
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors tabular-nums ${
                    activeTab === 'history'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  History
                  {historyEntries.length > 0 && (
                    <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[11px] font-semibold text-slate-700">
                      {historyEntries.length}
                    </span>
                  )}
                </button>
              </div>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPromptModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Copy Extraction Prompt
            </button>
            <button
              type="button"
              onClick={() => setAddExamModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-800 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Exam
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Validation Error Alert (e.g., if lazy-loading a Focus Exam fails) */}
        {validationIssues.length > 0 && (
          <section
            role="alert"
            aria-label="Exam validation errors"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-sm font-semibold text-rose-900">
                    Could not load Exam ({validationIssues.length}{' '}
                    {validationIssues.length === 1 ? 'issue' : 'issues'})
                  </h2>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-rose-800">
                    {validationIssues.map((issue, idx) => (
                      <li key={`${issue.path}-${idx}`}>
                        <span className="font-mono text-xs font-medium text-rose-900">
                          {issue.path}
                        </span>
                        {': '}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setValidationIssues([])}
                aria-label="Dismiss validation errors"
                className="rounded-md p-1 text-rose-600 hover:bg-rose-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {activeTab === 'exams' ? (
          <section aria-label="Exams Library" className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                  Exams
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Choose a Focus DU B-Unit paper or one of your added Custom Exams to begin an Attempt.
                </p>
              </div>
              {customExamsLoading && (
                <span className="text-xs text-slate-500">Syncing custom library…</span>
              )}
            </div>

            {/* Subject & Custom Filter Pills */}
            <div
              role="group"
              aria-label="Filter Exams by Subject"
              className="flex flex-wrap gap-2"
            >
              {filterPills.map((pill) => {
                const isSelected = effectiveFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSubjectFilter(pill.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors tabular-nums sm:text-sm ${
                      isSelected
                        ? 'border-indigo-700 bg-indigo-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[11px] font-semibold ${
                        isSelected
                          ? 'bg-indigo-600 text-indigo-50'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Full-Width Exams Grid */}
            {visibleExamCards.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-800">
                  No Exams match this filter yet.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Select All or click Add Exam in the menu bar to import a new Exam.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleExamCards.map((card) => {
                  const isLoading =
                    card.kind === 'focus' && loadingSlug === card.focusSlug;
                  return (
                    <div
                      key={card.key}
                      className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-2xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/20"
                    >
                      {card.kind === 'custom' && card.customEntry && (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteCustomExam(card.customEntry!)}
                          aria-label={`Delete Custom Exam ${card.title}`}
                          title="Delete Custom Exam"
                          className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={loadingSlug !== null}
                        onClick={() => void handleCardClick(card)}
                        className="flex h-full w-full flex-col justify-between rounded-xl p-5 text-left disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                      >
                        <div className="space-y-3">
                          <div
                            className={`flex flex-wrap items-center gap-1.5 ${
                              card.kind === 'custom' ? 'pr-8' : ''
                            }`}
                          >
                            {card.subjects.map((subject) => (
                              <span
                                key={subject}
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getSubjectBadgeClass(subject)}`}
                              >
                                {subject}
                              </span>
                            ))}
                            {card.kind === 'custom' && (
                              <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                                Custom
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-semibold leading-snug text-slate-900 group-hover:text-indigo-800">
                            {card.title}
                          </h3>
                        </div>

                        <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 tabular-nums">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            {card.questionCount !== undefined && (
                              <span>
                                <strong className="font-semibold text-slate-800">
                                  {card.questionCount}
                                </strong>{' '}
                                {card.questionCount === 1 ? 'Question' : 'Questions'}
                              </span>
                            )}
                            {card.durationMinutes !== undefined && (
                              <span>· {card.durationMinutes} min</span>
                            )}
                            {card.passageCount !== undefined && card.passageCount > 0 && (
                              <span>
                                · {card.passageCount}{' '}
                                {card.passageCount === 1 ? 'Passage' : 'Passages'}
                              </span>
                            )}
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-indigo-700 group-hover:text-indigo-800">
                            {isLoading ? 'Loading…' : 'Open'}
                            {!isLoading && (
                              <ArrowRight
                                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* Full-Width History Tab */
          <section
            aria-label="Recent History"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <History className="h-5 w-5 text-indigo-700" aria-hidden="true" />
                  Recent History
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Your last 15 completed Attempts are saved locally for full review and retakes.
                </p>
              </div>
              {historyEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setClearHistoryConfirmOpen(true)}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                >
                  Clear All
                </button>
              )}
            </div>

            {!historyAvailable && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <span>
                  Local History storage (IndexedDB) is unavailable in this browser context. You can still take Exams and review results immediately after submitting.
                  {historyError ? ` (${historyError})` : ''}
                </span>
              </div>
            )}

            {historyLoading ? (
              <p className="mt-6 text-sm text-slate-500">Loading saved Attempts…</p>
            ) : historyEntries.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  No completed Attempts yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Complete any Exam to review your Score, Explanations, and Subject breakdown here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('exams')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                >
                  Browse Exams
                </button>
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-slate-200">
                {historyEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 sm:text-base">
                          {entry.exam.examTitle}
                        </h3>
                        {entry.isRetryAttempt && (
                          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Retry
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                        <span>{formatTimestamp(entry.submittedAt)}</span>
                        <span className="font-semibold text-slate-900">
                          Net Score: {formatScore(entry.result.netScore)} / {entry.result.total}
                        </span>
                        <span>Accuracy: {formatAccuracy(entry.result.accuracy)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {formatMMSS(entry.timeTakenSeconds)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onReviewHistory(entry)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          stageExam(
                            entry.exam,
                            entry.overrides,
                            Boolean(entry.isRetryAttempt),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        Retake
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHistory(entry.id)}
                        aria-label={`Delete History Entry for ${entry.exam.examTitle}`}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      {/* Start Exam / Overrides Modal */}
      <StartExamModal
        stagedExam={stagedExam}
        saveWarning={customExamSaveWarning}
        onClose={() => onStageExam(null)}
        onStartExam={onStartExam}
      />

      {/* Add Exam Modal */}
      <AddExamModal
        open={addExamModalOpen}
        onClose={() => setAddExamModalOpen(false)}
        onImportExam={handleModalImportExam}
      />

      {/* Extraction Prompt Modal */}
      <ExtractionPromptModal
        open={promptModalOpen}
        onClose={() => setPromptModalOpen(false)}
      />

      {/* Delete Custom Exam Confirmation Modal */}
      <ModalDialog
        open={pendingDeleteCustomExam !== null}
        onClose={() => setPendingDeleteCustomExam(null)}
        title="Delete Custom Exam?"
        description="This removes the Custom Exam from your saved library."
        footer={
          <>
            <button
              type="button"
              autoFocus
              onClick={() => setPendingDeleteCustomExam(null)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!pendingDeleteCustomExam) return;
                const id = pendingDeleteCustomExam.id;
                setPendingDeleteCustomExam(null);
                void onDeleteCustomExam(id);
              }}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
            >
              Delete Custom Exam
            </button>
          </>
        }
      >
        {pendingDeleteCustomExam && (
          <p className="text-sm text-slate-700">
            Delete{' '}
            <strong className="font-semibold text-slate-900">
              {pendingDeleteCustomExam.exam.examTitle}
            </strong>{' '}
            from your Exams library? Past History Entries from completed Attempts will not be affected.
          </p>
        )}
      </ModalDialog>

      {/* Clear All History Confirmation Modal */}
      <ModalDialog
        open={clearHistoryConfirmOpen}
        onClose={() => setClearHistoryConfirmOpen(false)}
        title="Clear all History Entries?"
        description="This permanently removes all saved Attempts and Exam snapshots from this browser."
        footer={
          <>
            <button
              type="button"
              autoFocus
              onClick={() => setClearHistoryConfirmOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setClearHistoryConfirmOpen(false);
                onClearHistory();
              }}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
            >
              Clear All History
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          You currently have{' '}
          <strong className="font-semibold text-slate-900 tabular-nums">
            {historyEntries.length}
          </strong>{' '}
          saved {historyEntries.length === 1 ? 'History Entry' : 'History Entries'}. This action cannot be undone.
        </p>
      </ModalDialog>
    </div>
  );
}
