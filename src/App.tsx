import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadFocusExam } from './data/focusExams';
import { stripAnswerSecrets } from './domain/parser';
import { buildRetryExam, scoreAttempt } from './domain/scoring';
import { createDeadline, getTimeTakenSeconds, isExpired } from './domain/timer';
import type {
  ActiveAttempt,
  AutoSubmittedReason,
  Exam,
  ExamOverrides,
  HistoryEntry,
  OptionLabelStyle,
  SavedCustomExam,
  ValidationIssue,
} from './domain/types';
import {
  clearActiveAttempt,
  clearActiveResult,
  loadActiveAttempt,
  loadActiveResult,
  saveActiveAttempt,
  saveActiveResult,
} from './storage/activeAttempt';
import {
  deleteCustomExam,
  listCustomExams,
  saveCustomExam,
} from './storage/customExamsDb';
import {
  clearHistory,
  deleteHistoryEntry,
  listHistory,
  saveHistoryEntry,
} from './storage/historyDb';
import { ExamView } from './views/ExamView';
import { ResultView } from './views/ResultView';
import { SetupView, type StagedExamState } from './views/SetupView';

function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function scrollToTopInstant(): void {
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function buildHistoryEntryFromAttempt(
  attempt: ActiveAttempt,
  submittedAt: number,
  reason: AutoSubmittedReason | null,
): HistoryEntry {
  const timeTakenSeconds =
    reason !== null
      ? Math.max(0, Math.round(attempt.overrides.durationMinutes * 60))
      : getTimeTakenSeconds(
          attempt.startedAt,
          submittedAt,
          attempt.overrides.durationMinutes,
        );

  const result = scoreAttempt(
    attempt.exam,
    attempt.answers,
    attempt.overrides.negativeMark,
  );

  const entry: HistoryEntry = {
    id: attempt.attemptId,
    exam: attempt.exam,
    answers: { ...attempt.answers },
    flaggedIds: [...attempt.flaggedIds],
    overrides: { ...attempt.overrides },
    startedAt: attempt.startedAt,
    submittedAt,
    timeTakenSeconds,
    autoSubmittedReason: reason,
    result,
  };

  if (attempt.isRetryAttempt) {
    entry.isRetryAttempt = true;
  }

  return entry;
}

interface InitialBootState {
  activeAttempt: ActiveAttempt | null;
  activeResult: HistoryEntry | null;
  expiredEntryToPersist: HistoryEntry | null;
}

function computeInitialBootState(): InitialBootState {
  const savedAttempt = loadActiveAttempt();
  if (savedAttempt) {
    const now = Date.now();
    if (isExpired(savedAttempt.endsAt, now)) {
      const entry = buildHistoryEntryFromAttempt(
        savedAttempt,
        now,
        'expired-on-reload',
      );
      return {
        activeAttempt: null,
        activeResult: entry,
        expiredEntryToPersist: entry,
      };
    }

    return {
      activeAttempt: savedAttempt,
      activeResult: null,
      expiredEntryToPersist: null,
    };
  }

  const savedResult = loadActiveResult();
  if (savedResult) {
    return {
      activeAttempt: null,
      activeResult: savedResult,
      expiredEntryToPersist: null,
    };
  }

  return {
    activeAttempt: null,
    activeResult: null,
    expiredEntryToPersist: null,
  };
}

export function App() {
  const [bootState] = useState<InitialBootState>(() => computeInitialBootState());
  const [activeAttempt, setActiveAttempt] = useState<ActiveAttempt | null>(
    bootState.activeAttempt,
  );
  const [activeResult, setActiveResult] = useState<HistoryEntry | null>(
    bootState.activeResult,
  );
  const [stagedExam, setStagedExam] = useState<StagedExamState | null>(null);

  const [customExams, setCustomExams] = useState<SavedCustomExam[]>([]);
  const [customExamsLoading, setCustomExamsLoading] = useState(true);
  const [customExamSaveWarning, setCustomExamSaveWarning] = useState<string | null>(
    null,
  );

  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyAvailable, setHistoryAvailable] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | undefined>(undefined);
  const [historySaveWarning, setHistorySaveWarning] = useState<string | null>(null);

  const activeAttemptRef = useRef<ActiveAttempt | null>(activeAttempt);
  activeAttemptRef.current = activeAttempt;

  const persistedBootEntryIdRef = useRef<string | null>(null);

  const refreshHistory = useCallback(async () => {
    const res = await listHistory();
    setHistoryEntries(res.entries);
    setHistoryAvailable(res.available);
    setHistoryError(res.error);
    setHistoryLoading(false);
  }, []);

  const refreshCustomExams = useCallback(async () => {
    const res = await listCustomExams();
    setCustomExams(res.exams);
    setCustomExamsLoading(false);
  }, []);

  const persistHistoryEntry = useCallback(
    async (entry: HistoryEntry) => {
      const res = await saveHistoryEntry(entry);
      if (!res.ok) {
        setHistoryAvailable(res.available);
        setHistorySaveWarning(
          'Could not save this Attempt to local History (IndexedDB unavailable). You can still review your full result here.',
        );
      } else {
        setHistorySaveWarning(null);
        await refreshHistory();
      }
    },
    [refreshHistory],
  );

  // Initial History + Custom Exams load + persist auto-submitted Attempt if expired while away
  useEffect(() => {
    let cancelled = false;

    async function syncOnMount() {
      const expiredEntry = bootState.expiredEntryToPersist;
      if (expiredEntry && persistedBootEntryIdRef.current !== expiredEntry.id) {
        persistedBootEntryIdRef.current = expiredEntry.id;
        saveActiveResult(expiredEntry);
        clearActiveAttempt();
        const saveRes = await saveHistoryEntry(expiredEntry);
        if (!cancelled && !saveRes.ok) {
          setHistoryAvailable(saveRes.available);
          setHistorySaveWarning(
            'Could not save this Attempt to local History (IndexedDB unavailable). You can still review your full result here.',
          );
        }
      }

      const [historyRes, customRes] = await Promise.all([
        listHistory(),
        listCustomExams(),
      ]);

      if (!cancelled) {
        setHistoryEntries(historyRes.entries);
        setHistoryAvailable(historyRes.available);
        setHistoryError(historyRes.error);
        setHistoryLoading(false);

        setCustomExams(customRes.exams);
        setCustomExamsLoading(false);
      }
    }

    void syncOnMount();
    return () => {
      cancelled = true;
    };
  }, [bootState.expiredEntryToPersist]);

  // Strict Answer Isolation: strip correctIndex & explanation before passing to ExamView
  const isolatedAttemptExam = useMemo(
    () => (activeAttempt ? stripAnswerSecrets(activeAttempt.exam) : null),
    [activeAttempt?.exam],
  );

  const stageLoadedExam = useCallback(
    (exam: Exam, overrides?: Partial<ExamOverrides>, isRetry = false) => {
      setStagedExam({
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
    },
    [],
  );

  const handleStageExam = useCallback((staged: StagedExamState | null) => {
    if (staged === null) {
      setCustomExamSaveWarning(null);
    }
    setStagedExam(staged);
  }, []);

  const handleSelectFocusExam = useCallback(
    async (slug: string): Promise<ValidationIssue[]> => {
      setCustomExamSaveWarning(null);
      const result = await loadFocusExam(slug);
      if (result.ok) {
        stageLoadedExam(result.exam);
        return [];
      }
      return result.issues;
    },
    [stageLoadedExam],
  );

  const handleImportCustomExam = useCallback(
    async (exam: Exam) => {
      const entry: SavedCustomExam = {
        id: createUniqueId('custom-exam'),
        exam,
        addedAt: Date.now(),
      };
      const saveRes = await saveCustomExam(entry);
      if (saveRes.ok) {
        setCustomExamSaveWarning(null);
        await refreshCustomExams();
      } else {
        setCustomExamSaveWarning(
          'Could not save this Custom Exam permanently (IndexedDB unavailable). You can still start this one-off Attempt now.',
        );
      }
      stageLoadedExam(exam);
    },
    [refreshCustomExams, stageLoadedExam],
  );

  const handleDeleteCustomExam = useCallback(
    async (id: string) => {
      await deleteCustomExam(id);
      await refreshCustomExams();
    },
    [refreshCustomExams],
  );

  const startFreshAttempt = useCallback(
    (exam: Exam, overrides: ExamOverrides, isRetryAttempt?: boolean) => {
      const startedAt = Date.now();
      const normalizedOverrides: ExamOverrides = {
        durationMinutes: overrides.durationMinutes,
        negativeMark: overrides.negativeMark,
        optionLabelStyle: overrides.optionLabelStyle ?? 'auto',
      };
      const attempt: ActiveAttempt = {
        attemptId: createUniqueId('attempt'),
        exam,
        overrides: normalizedOverrides,
        startedAt,
        endsAt: createDeadline(startedAt, normalizedOverrides.durationMinutes),
        answers: {},
        flaggedIds: [],
        ...(isRetryAttempt ? { isRetryAttempt: true } : {}),
      };

      clearActiveResult();
      saveActiveAttempt(attempt);
      activeAttemptRef.current = attempt;
      setActiveResult(null);
      setHistorySaveWarning(null);
      setCustomExamSaveWarning(null);
      setStagedExam(null);
      setActiveAttempt(attempt);
      scrollToTopInstant();
    },
    [],
  );

  const updateActiveAttempt = useCallback(
    (updater: (current: ActiveAttempt) => ActiveAttempt) => {
      const current = activeAttemptRef.current;
      if (!current) return;
      const next = updater(current);
      saveActiveAttempt(next);
      activeAttemptRef.current = next;
      setActiveAttempt(next);
    },
    [],
  );

  const handleSelectAnswer = useCallback(
    (questionId: number, optionIndex: number) => {
      updateActiveAttempt((current) => ({
        ...current,
        answers: {
          ...current.answers,
          [questionId]: optionIndex,
        },
      }));
    },
    [updateActiveAttempt],
  );

  const handleClearAnswer = useCallback(
    (questionId: number) => {
      updateActiveAttempt((current) => {
        if (!(questionId in current.answers)) return current;
        const { [questionId]: _removed, ...rest } = current.answers;
        return {
          ...current,
          answers: rest,
        };
      });
    },
    [updateActiveAttempt],
  );

  const handleToggleFlag = useCallback(
    (questionId: number) => {
      updateActiveAttempt((current) => {
        const exists = current.flaggedIds.includes(questionId);
        const flaggedIds = exists
          ? current.flaggedIds.filter((id) => id !== questionId)
          : [...current.flaggedIds, questionId];
        return {
          ...current,
          flaggedIds,
        };
      });
    },
    [updateActiveAttempt],
  );

  const handleChangeOptionLabelStyle = useCallback(
    (style: OptionLabelStyle) => {
      updateActiveAttempt((current) => ({
        ...current,
        overrides: {
          ...current.overrides,
          optionLabelStyle: style,
        },
      }));
    },
    [updateActiveAttempt],
  );

  const finalizeActiveAttempt = useCallback(
    (reason: AutoSubmittedReason | null) => {
      const current = activeAttemptRef.current;
      if (!current) return;

      const entry = buildHistoryEntryFromAttempt(current, Date.now(), reason);
      clearActiveAttempt();
      saveActiveResult(entry);
      activeAttemptRef.current = null;
      setActiveAttempt(null);
      setActiveResult(entry);
      setHistorySaveWarning(null);
      scrollToTopInstant();
      void persistHistoryEntry(entry);
    },
    [persistHistoryEntry],
  );

  const handleManualSubmit = useCallback(() => {
    finalizeActiveAttempt(null);
  }, [finalizeActiveAttempt]);

  const handleTimerExpire = useCallback(() => {
    finalizeActiveAttempt('deadline-expired');
  }, [finalizeActiveAttempt]);

  const handleDiscardAttempt = useCallback(() => {
    clearActiveAttempt();
    activeAttemptRef.current = null;
    setActiveAttempt(null);
    setActiveResult(null);
    setHistorySaveWarning(null);
    scrollToTopInstant();
    void refreshHistory();
    void refreshCustomExams();
  }, [refreshCustomExams, refreshHistory]);

  const handleReviewHistory = useCallback((entry: HistoryEntry) => {
    saveActiveResult(entry);
    setActiveResult(entry);
    setHistorySaveWarning(null);
    scrollToTopInstant();
  }, []);

  const handleDeleteHistory = useCallback(
    async (id: string) => {
      await deleteHistoryEntry(id);
      await refreshHistory();
    },
    [refreshHistory],
  );

  const handleClearHistory = useCallback(async () => {
    await clearHistory();
    await refreshHistory();
  }, [refreshHistory]);

  const handleRetakeFromResult = useCallback(
    (entry: HistoryEntry) => {
      startFreshAttempt(entry.exam, entry.overrides, entry.isRetryAttempt);
    },
    [startFreshAttempt],
  );

  const handlePracticeWrongUnanswered = useCallback(
    (entry: HistoryEntry) => {
      const retryExam = buildRetryExam(
        entry.exam,
        entry.answers,
        entry.overrides.durationMinutes,
      );
      if (!retryExam) return;

      clearActiveResult();
      setActiveResult(null);
      setHistorySaveWarning(null);
      setCustomExamSaveWarning(null);
      setStagedExam({
        exam: retryExam,
        overrides: {
          durationMinutes: retryExam.durationMinutes,
          negativeMark: entry.overrides.negativeMark,
          optionLabelStyle: entry.overrides.optionLabelStyle ?? 'auto',
        },
        isRetryAttempt: true,
      });
      void refreshHistory();
      scrollToTopInstant();
    },
    [refreshHistory],
  );

  const handleLoadNewExam = useCallback(() => {
    clearActiveResult();
    setActiveResult(null);
    setStagedExam(null);
    setHistorySaveWarning(null);
    setCustomExamSaveWarning(null);
    void refreshHistory();
    void refreshCustomExams();
    scrollToTopInstant();
  }, [refreshCustomExams, refreshHistory]);

  if (activeAttempt && isolatedAttemptExam) {
    return (
      <ExamView
        exam={isolatedAttemptExam}
        durationMinutes={activeAttempt.overrides.durationMinutes}
        negativeMark={activeAttempt.overrides.negativeMark}
        endsAt={activeAttempt.endsAt}
        answers={activeAttempt.answers}
        flaggedIds={activeAttempt.flaggedIds}
        optionLabelStyle={activeAttempt.overrides.optionLabelStyle ?? 'auto'}
        isRetryAttempt={activeAttempt.isRetryAttempt}
        onSelectAnswer={handleSelectAnswer}
        onClearAnswer={handleClearAnswer}
        onToggleFlag={handleToggleFlag}
        onChangeOptionLabelStyle={handleChangeOptionLabelStyle}
        onSubmit={handleManualSubmit}
        onExpire={handleTimerExpire}
        onDiscard={handleDiscardAttempt}
      />
    );
  }

  if (activeResult) {
    return (
      <ResultView
        entry={activeResult}
        historySaveWarning={historySaveWarning}
        onRetakeExam={handleRetakeFromResult}
        onPracticeWrongUnanswered={handlePracticeWrongUnanswered}
        onLoadNewExam={handleLoadNewExam}
      />
    );
  }

  return (
    <SetupView
      stagedExam={stagedExam}
      onStageExam={handleStageExam}
      onStartExam={startFreshAttempt}
      customExams={customExams}
      customExamsLoading={customExamsLoading}
      customExamSaveWarning={customExamSaveWarning}
      onImportCustomExam={handleImportCustomExam}
      onDeleteCustomExam={handleDeleteCustomExam}
      onSelectFocusExam={handleSelectFocusExam}
      historyEntries={historyEntries}
      historyAvailable={historyAvailable}
      historyLoading={historyLoading}
      historyError={historyError}
      onReviewHistory={handleReviewHistory}
      onDeleteHistory={handleDeleteHistory}
      onClearHistory={handleClearHistory}
    />
  );
}

export default App;
