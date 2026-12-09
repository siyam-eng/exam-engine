import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Clock,
  Eye,
  FileJson,
  FileText,
  History,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getFocusExams, loadFocusExam, type FocusExamMeta } from '../data/focusExams';
import { SAMPLE_EXAM } from '../data/sampleExam';
import { parseExamJson } from '../domain/parser';
import { formatMMSS } from '../domain/timer';
import type {
  Exam,
  ExamOverrides,
  HistoryEntry,
  ValidationIssue,
} from '../domain/types';
import { ExtractionPromptModal } from '../components/ExtractionPromptModal';
import { ModalDialog } from '../components/ModalDialog';
import {
  formatAccuracy,
  formatScore,
  formatTimestamp,
  getSubjectCounts,
} from '../utils/format';

export interface StagedExamState {
  exam: Exam;
  overrides: ExamOverrides;
  isRetryAttempt?: boolean;
}

export interface SetupViewProps {
  stagedExam: StagedExamState | null;
  onStageExam: (staged: StagedExamState | null) => void;
  onStartExam: (exam: Exam, overrides: ExamOverrides, isRetryAttempt?: boolean) => void;
  historyEntries: HistoryEntry[];
  historyAvailable: boolean;
  historyLoading: boolean;
  historyError?: string;
  onReviewHistory: (entry: HistoryEntry) => void;
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
}

const SUBJECT_BADGE_STYLES: Record<string, string> = {
  Bangla: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  English: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'General Knowledge': 'bg-amber-50 text-amber-800 border-amber-200',
};

function getSubjectBadgeClass(subject: string): string {
  return (
    SUBJECT_BADGE_STYLES[subject] ?? 'bg-slate-100 text-slate-700 border-slate-200'
  );
}

export function SetupView({
  stagedExam,
  onStageExam,
  onStartExam,
  historyEntries,
  historyAvailable,
  historyLoading,
  historyError,
  onReviewHistory,
  onDeleteHistory,
  onClearHistory,
}: SetupViewProps) {
  const focusExams = useMemo(() => getFocusExams(), []);
  const groupedFocusExams = useMemo(() => {
    const map = new Map<string, FocusExamMeta[]>();
    for (const meta of focusExams) {
      const list = map.get(meta.subjectGroup);
      if (list) {
        list.push(meta);
      } else {
        map.set(meta.subjectGroup, [meta]);
      }
    }
    return Array.from(map.entries());
  }, [focusExams]);

  const [loaderMode, setLoaderMode] = useState<'file' | 'paste'>('file');
  const [rawJson, setRawJson] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [promptModalOpen, setPromptModalOpen] = useState(false);
  const [clearHistoryConfirmOpen, setClearHistoryConfirmOpen] = useState(false);

  const [durationInput, setDurationInput] = useState('');
  const [negativeMarkInput, setNegativeMarkInput] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCardRef = useRef<HTMLElement | null>(null);
  const durationInputId = useId();
  const negativeMarkInputId = useId();
  const pasteTextareaId = useId();

  useEffect(() => {
    if (stagedExam) {
      setDurationInput(String(stagedExam.overrides.durationMinutes));
      setNegativeMarkInput(String(stagedExam.overrides.negativeMark));
      if (typeof previewCardRef.current?.scrollIntoView === 'function') {
        previewCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [stagedExam]);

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

  function stageLoadedExam(exam: Exam, overrides?: Partial<ExamOverrides>, isRetry = false) {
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

  async function handleSelectFocusExam(slug: string) {
    setLoadingSlug(slug);
    setValidationIssues([]);
    try {
      const result = await loadFocusExam(slug);
      if (result.ok) {
        stageLoadedExam(result.exam);
      } else {
        setValidationIssues(result.issues);
      }
    } finally {
      setLoadingSlug(null);
    }
  }

  function handleLoadSampleExam() {
    stageLoadedExam(SAMPLE_EXAM);
  }

  function handleParseRawJson() {
    const result = parseExamJson(rawJson);
    if (result.ok) {
      stageLoadedExam(result.exam);
    } else {
      setValidationIssues(result.issues);
    }
  }

  async function handleFile(file: File | null | undefined) {
    if (!file) return;
    setValidationIssues([]);
    try {
      const text = await file.text();
      const result = parseExamJson(text);
      if (result.ok) {
        stageLoadedExam(result.exam);
      } else {
        setValidationIssues(result.issues);
      }
    } catch (error) {
      setValidationIssues([
        {
          path: 'file',
          message:
            error instanceof Error
              ? `Could not read file: ${error.message}`
              : 'Could not read the selected file.',
        },
      ]);
    }
  }

  function handleStartClick(e: React.FormEvent) {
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

  const stagedSubjectBreakdown = useMemo(
    () => (stagedExam ? getSubjectCounts(stagedExam.exam.questions) : []),
    [stagedExam],
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#0f172a]">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Exam Engine
            </h1>
            <p className="text-sm text-slate-600">
              Timed DU B-Unit MCQ practice for Bangla, English, and General Knowledge
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPromptModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Copy Extraction Prompt
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Validation Error Alert */}
        {validationIssues.length > 0 && (
          <section
            role="alert"
            aria-label="Exam validation errors"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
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

        {/* Loaded Exam Preview & Overrides Card */}
        {stagedExam && (
          <section
            ref={previewCardRef}
            aria-label="Loaded Exam Preview"
            className="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {stagedExam.isRetryAttempt && (
                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      Retry: Wrong &amp; Unanswered Questions
                    </span>
                  )}
                  <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-800">
                    Ready to start
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                  {stagedExam.exam.examTitle}
                </h2>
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
              <button
                type="button"
                onClick={() => onStageExam(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                Cancel / Choose Another
              </button>
            </div>

            {/* Subject Breakdown Badges */}
            <div className="mt-4 flex flex-wrap gap-2">
              {stagedSubjectBreakdown.map(({ subject, count }) => (
                <span
                  key={subject}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums ${getSubjectBadgeClass(subject)}`}
                >
                  <span>{subject}</span>
                  <span className="font-semibold">{count}</span>
                </span>
              ))}
            </div>

            {/* Editable Attempt Overrides */}
            <form
              onSubmit={handleStartClick}
              className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-start"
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

              <div className="sm:col-span-2 lg:col-span-1">
                <span
                  aria-hidden="true"
                  className="hidden select-none text-sm font-medium lg:block"
                >
                  &nbsp;
                </span>
                <button
                  type="submit"
                  disabled={!isDurationValid || !isNegativeMarkValid}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 lg:mt-1.5 lg:w-auto"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Start Exam
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Two-column main content */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
          {/* Left Column: Preloaded Focus Exams + Custom JSON Loader */}
          <div className="space-y-6">
            {/* Preloaded Focus DU B-Unit Exams */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <BookOpen className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                    Focus DU B-Unit Exams
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Pick a preloaded coaching Exam to inspect its Subjects and begin an Attempt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLoadSampleExam}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Load 8-Question Demo Exam
                </button>
              </div>

              {groupedFocusExams.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                  No preloaded Focus Exams found. Load the 8-Question Demo Exam or upload a custom JSON file below.
                </p>
              ) : (
                <div className="mt-5 space-y-5">
                  {groupedFocusExams.map(([group, exams]) => (
                    <div key={group}>
                      <div className="mb-2 flex items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getSubjectBadgeClass(group)}`}
                        >
                          {group}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {exams.length} {exams.length === 1 ? 'Exam' : 'Exams'}
                        </span>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {exams.map((meta) => {
                          const isLoading = loadingSlug === meta.slug;
                          return (
                            <button
                              key={meta.slug}
                              type="button"
                              disabled={loadingSlug !== null}
                              onClick={() => handleSelectFocusExam(meta.slug)}
                              className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/30 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-slate-900 group-hover:text-indigo-800">
                                  {meta.label}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {isLoading ? 'Loading…' : 'Preview & configure'}
                                </div>
                              </div>
                              <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-700">
                                Load
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Custom JSON Loader */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <FileJson className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                    Load Custom Exam JSON
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Import an Exam generated from any coaching PDF via file upload or raw JSON paste.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Custom JSON input mode"
                  className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loaderMode === 'file'}
                    onClick={() => setLoaderMode('file')}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      loaderMode === 'file'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Upload File
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loaderMode === 'paste'}
                    onClick={() => setLoaderMode('paste')}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      loaderMode === 'paste'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Paste JSON
                  </button>
                </div>
              </div>

              {loaderMode === 'file' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    void handleFile(file);
                  }}
                  className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                    isDragging
                      ? 'border-indigo-500 bg-indigo-50/50'
                      : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                  }`}
                >
                  <Upload className="h-7 w-7 text-slate-400" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-medium text-slate-800">
                    Drop a{' '}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs">
                      .json
                    </code>{' '}
                    Exam file here
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Or browse your device to select an Exam file
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    aria-label="Choose Exam JSON file"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      void handleFile(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  >
                    Choose JSON File
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <label htmlFor={pasteTextareaId} className="sr-only">
                    Paste Exam JSON
                  </label>
                  <textarea
                    id={pasteTextareaId}
                    rows={7}
                    value={rawJson}
                    onChange={(e) => setRawJson(e.target.value)}
                    placeholder='{"examTitle": "...", "durationMinutes": 45, "negativeMark": 0.25, "questions": [...]}'
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/60 p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      Markdown code fences (```json) are stripped automatically.
                    </span>
                    <button
                      type="button"
                      onClick={handleParseRawJson}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                    >
                      Parse &amp; Preview
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Recent History Panel */}
          <aside
            aria-label="Recent History"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <History className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                Recent History
              </h2>
              {historyEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setClearHistoryConfirmOpen(true)}
                  className="text-xs font-medium text-rose-700 hover:text-rose-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                >
                  Clear All
                </button>
              )}
            </div>

            {!historyAvailable && (
              <div
                role="status"
                className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  Local History storage (IndexedDB) is unavailable in this browser context. You can still take Exams and review results immediately after submitting.
                  {historyError ? ` (${historyError})` : ''}
                </span>
              </div>
            )}

            {historyLoading ? (
              <p className="mt-4 text-sm text-slate-500">Loading saved Attempts…</p>
            ) : historyEntries.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-700">No completed Attempts yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Your last 15 completed Attempts are saved here for full review and retakes.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200">
                {historyEntries.map((entry) => (
                  <li key={entry.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-slate-900">
                          {entry.exam.examTitle}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatTimestamp(entry.submittedAt)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-900 tabular-nums">
                        {formatScore(entry.result.netScore)} / {entry.result.total}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span>Accuracy: {formatAccuracy(entry.result.accuracy)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        {formatMMSS(entry.timeTakenSeconds)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onReviewHistory(entry)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          stageLoadedExam(
                            entry.exam,
                            entry.overrides,
                            Boolean(entry.isRetryAttempt),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        Retake
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHistory(entry.id)}
                        aria-label={`Delete History Entry for ${entry.exam.examTitle}`}
                        className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </main>

      {/* Extraction Prompt Modal */}
      <ExtractionPromptModal
        open={promptModalOpen}
        onClose={() => setPromptModalOpen(false)}
      />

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
