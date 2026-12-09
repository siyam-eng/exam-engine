import 'fake-indexeddb/auto';
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { SAMPLE_EXAM } from './data/sampleExam';
import {
  clearActiveAttempt,
  clearActiveResult,
  loadActiveAttempt,
  saveActiveAttempt,
} from './storage/activeAttempt';
import { clearHistory, listHistory } from './storage/historyDb';

describe('Exam Engine UI integration', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearActiveAttempt();
    clearActiveResult();
    await clearHistory();
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('loads Sample Exam, applies overrides, starts Attempt, and enforces strict Answer Isolation', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    // Load 8-Question Demo Exam
    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));

    const preview = screen.getByRole('region', { name: /Loaded Exam Preview/i });
    expect(within(preview).getByText(SAMPLE_EXAM.examTitle)).toBeInTheDocument();
    expect(within(preview).getByText(/Bangla/i)).toBeInTheDocument();
    expect(within(preview).getByText(/English/i)).toBeInTheDocument();
    expect(within(preview).getByText(/General Knowledge/i)).toBeInTheDocument();

    // Edit overrides: duration = 12, negativeMark = 0.33 (custom non-0.05 decimal)
    const durationInput = within(preview).getByLabelText(/Duration \(minutes\)/i);
    const negInput = within(preview).getByLabelText(/Negative Mark per Wrong Answer/i);
    await user.clear(durationInput);
    await user.type(durationInput, '12');
    await user.clear(negInput);
    await user.type(negInput, '0.33');

    await user.click(within(preview).getByRole('button', { name: /Start Exam/i }));

    // Active ExamView rendered with overridden Negative Mark
    expect(screen.getByRole('heading', { name: SAMPLE_EXAM.examTitle })).toBeInTheDocument();
    expect(screen.getByText('-0.33')).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: /Time remaining/i })).toHaveTextContent(/12:00|11:59/);

    // Shared passage p1 rendered ONCE above Q3 and Q4
    expect(
      screen.getAllByText(/Public libraries have long served as quiet equalizers/i),
    ).toHaveLength(1);

    // STRICT ANSWER ISOLATION: none of the explanations or correctIndex hints appear anywhere in the DOM
    for (const q of SAMPLE_EXAM.questions) {
      if (q.explanation) {
        expect(container.innerHTML).not.toContain(q.explanation);
      }
    }
    expect(container.innerHTML).not.toContain('correctIndex');
    expect(screen.queryByText(/^Explanation$/)).not.toBeInTheDocument();
  });

  it('supports Option selection, Clear Selection, Flag toggle, Option label style switch, and cross-Subject Palette jump', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));
    await user.click(screen.getByRole('button', { name: /Start Exam/i }));

    // Select an Option on Q1 (Bangla)
    const q1Card = screen.getByRole('article', { name: 'Question 1' });
    const q1Opt0 = within(q1Card).getByRole('button', { name: /অতুলপ্রসাদ সেন/i });
    await user.click(q1Opt0);
    expect(q1Opt0).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Answered:/i)).toHaveTextContent('Answered: 1 / 8');

    // Clear Selection removes Answer and updates count back to 0
    await user.click(within(q1Card).getByRole('button', { name: /Clear Selection/i }));
    expect(q1Opt0).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/Answered:/i)).toHaveTextContent('Answered: 0 / 8');

    // Toggle Flag on Q1
    const flagBtn = within(q1Card).getByRole('button', { name: /^Flag$/i });
    await user.click(flagBtn);
    expect(within(q1Card).getByRole('button', { name: /^Flagged$/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Option label style toggle: Auto -> Latin (A-D) -> Bangla (ক-ঘ)
    // In Auto mode, Bangla Q1 has 'ক' and English Q3 has 'A'
    expect(within(q1Card).getByText('Option ক:')).toBeInTheDocument();
    const q3Card = screen.getByRole('article', { name: 'Question 3' });
    expect(within(q3Card).getByText('Option A:')).toBeInTheDocument();

    // Switch to Latin A-D -> Q1 becomes 'A'
    await user.click(screen.getByRole('button', { name: 'A-D' }));
    expect(within(q1Card).getByText('Option A:')).toBeInTheDocument();

    // Switch to Bangla ক-ঘ -> Q3 becomes 'ক'
    await user.click(screen.getByRole('button', { name: 'ক-ঘ' }));
    expect(within(q3Card).getByText('Option ক:')).toBeInTheDocument();

    // Filter to Bangla tab only -> Q3 (English) is hidden
    const tablist = screen.getByRole('tablist', { name: /Filter Questions by Subject/i });
    await user.click(within(tablist).getByRole('tab', { name: /Bangla/i }));
    expect(screen.queryByRole('article', { name: 'Question 3' })).not.toBeInTheDocument();

    // Click Question 3 in the desktop Palette -> switches Subject tab back to All & scrolls Q3 into view
    const palette = screen.getByRole('complementary', {
      name: /Question Navigation Palette/i,
    });
    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');
    await user.click(
      within(palette).getByRole('button', { name: /Question 3 \(English\)/i }),
    );

    expect(screen.getByRole('article', { name: 'Question 3' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: /^All/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('auto-resumes mid-Attempt on reload preserving Answers and Flags', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));
    await user.click(screen.getByRole('button', { name: /Start Exam/i }));

    const q1Card = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1Card).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));
    await user.click(within(q1Card).getByRole('button', { name: /^Flag$/i }));

    // Verify localStorage saved synchronously
    const saved = loadActiveAttempt();
    expect(saved?.answers[1]).toBe(0);
    expect(saved?.flaggedIds).toEqual([1]);

    // Simulate page reload (unmount + remount)
    firstRender.unmount();
    render(<App />);

    // Auto-resumed straight into ExamView with Q1 answered & flagged
    const resumedQ1 = screen.getByRole('article', { name: 'Question 1' });
    expect(
      within(resumedQ1).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(within(resumedQ1).getByRole('button', { name: /^Flagged$/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('auto-submits immediately on reload under StrictMode when wall-clock Deadline has passed while away', async () => {
    const now = Date.now();
    // Seed an active Attempt whose Deadline passed 5 minutes ago
    saveActiveAttempt({
      attemptId: 'expired-attempt-1',
      exam: SAMPLE_EXAM,
      overrides: { durationMinutes: 10, negativeMark: 0.25, optionLabelStyle: 'auto' },
      startedAt: now - 15 * 60_000,
      endsAt: now - 5 * 60_000,
      answers: { 1: 0, 2: 1 }, // Q1 correct (+1), Q2 wrong (-0.25) -> Net 0.75
      flaggedIds: [2],
    });

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    // Immediately in ResultView with expired-on-reload banner and full duration recorded (10:00)
    expect(
      screen.getByText(/The wall-clock Deadline passed while you were away/i),
    ).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: /Score Summary/i });
    expect(within(summary).getByText('0.75')).toBeInTheDocument();
    expect(within(summary).getByText('10:00')).toBeInTheDocument();

    // Active attempt cleared & History Entry persisted in IndexedDB even under React StrictMode
    await waitFor(async () => {
      expect(loadActiveAttempt()).toBeNull();
      const history = await listHistory();
      expect(history.entries).toHaveLength(1);
      expect(history.entries[0].autoSubmittedReason).toBe('expired-on-reload');
      expect(history.entries[0].timeTakenSeconds).toBe(600);
    });
  });

  it('runs full Submit flow with Net Score, Accuracy, Subject breakdown, Review filters, Explanations, History persistence, and Practice Wrong & Unanswered', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));
    await user.click(screen.getByRole('button', { name: /Start Exam/i }));

    // Answer Q1 correctly (index 0), Q2 wrongly (index 1), Q3 correctly (index 1), flag Q2
    // Remaining 5 unanswered -> Correct: 2, Wrong: 1, Unanswered: 5, Attempted: 3
    // Net Score: 2 - 0.25 = 1.75; Accuracy: 66.67%
    const q1 = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));

    const q2 = screen.getByRole('article', { name: 'Question 2' });
    await user.click(within(q2).getByRole('button', { name: /অর্ধেক চাঁদ/i }));
    await user.click(within(q2).getByRole('button', { name: /^Flag$/i }));

    const q3 = screen.getByRole('article', { name: 'Question 3' });
    await user.click(
      within(q3).getByRole('button', {
        name: /They provided free and equal access to knowledge/i,
      }),
    );

    // Open Submit confirmation modal — verify exact Unanswered (5) & Flagged (1) counts
    await user.click(screen.getByRole('button', { name: /Submit Exam/i }));
    expect(screen.getByText(/5 Unanswered Questions/i)).toBeInTheDocument();
    expect(screen.getByText(/1 Flagged Question/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));

    // ResultView checks
    const summary = screen.getByRole('region', { name: /Score Summary/i });
    expect(within(summary).getByText('1.75')).toBeInTheDocument();
    expect(within(summary).getByText('66.67%')).toBeInTheDocument();

    // Subject-wise breakdown table has Bangla, English, General Knowledge
    const breakdownTable = screen.getByRole('table');
    expect(within(breakdownTable).getByText('Bangla')).toBeInTheDocument();
    expect(within(breakdownTable).getByText('English')).toBeInTheDocument();
    expect(within(breakdownTable).getByText('General Knowledge')).toBeInTheDocument();

    // Explanations are now visible!
    expect(
      screen.getByText(/বিখ্যাত দেশাত্মবোধক গান/i),
    ).toBeInTheDocument();

    // Review filters: Wrong (1), Unanswered (5), Flagged (1), Correct (2)
    const filterGroup = screen.getByRole('group', { name: /Filter reviewed Questions/i });
    await user.click(within(filterGroup).getByRole('button', { name: /^Wrong/i }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article', { name: 'Review Question 2' })).toBeInTheDocument();

    await user.click(within(filterGroup).getByRole('button', { name: /^Unanswered/i }));
    expect(screen.getAllByRole('article')).toHaveLength(5);

    await user.click(within(filterGroup).getByRole('button', { name: /^Flagged/i }));
    expect(screen.getAllByRole('article')).toHaveLength(1);

    await user.click(within(filterGroup).getByRole('button', { name: /^Correct/i }));
    expect(screen.getAllByRole('article')).toHaveLength(2);

    // IndexedDB History Entry persisted
    await waitFor(async () => {
      const history = await listHistory();
      expect(history.entries).toHaveLength(1);
      expect(history.entries[0].result.netScore).toBe(1.75);
    });

    // Click "Practice Wrong & Unanswered (6)" -> returns to SetupView with Retry Exam preloaded
    // Proportional duration: round(10 * 6 / 8) = 8 minutes
    await user.click(
      screen.getByRole('button', { name: /Practice Wrong & Unanswered \(6\)/i }),
    );

    const retryPreview = screen.getByRole('region', { name: /Loaded Exam Preview/i });
    expect(
      within(retryPreview).getByText(/Retry: Wrong & Unanswered Questions/i),
    ).toBeInTheDocument();
    expect(within(retryPreview).getByText(`${SAMPLE_EXAM.examTitle} (Retry)`)).toBeInTheDocument();
    expect(within(retryPreview).getByLabelText(/Duration \(minutes\)/i)).toHaveValue(8);

    // Recent History panel on SetupView shows the saved Attempt
    const historyPanel = screen.getByRole('complementary', { name: /Recent History/i });
    expect(within(historyPanel).getByText(SAMPLE_EXAM.examTitle)).toBeInTheDocument();
    expect(within(historyPanel).getByText('1.75 / 8')).toBeInTheDocument();
  });

  it('displays em-dash (—) for Accuracy when submitting with 0 Questions Attempted and restores ResultView across reload', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));
    await user.click(screen.getByRole('button', { name: /Start Exam/i }));

    await user.click(screen.getByRole('button', { name: /Submit Exam/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));

    const summary = screen.getByRole('region', { name: /Score Summary/i });
    expect(within(summary).getByText('—')).toBeInTheDocument();
    expect(within(summary).getByText('0 attempted')).toBeInTheDocument();

    // Reloading while on ResultView restores ResultView
    firstRender.unmount();
    render(<App />);
    expect(screen.getByRole('region', { name: /Score Summary/i })).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('discards an active Attempt without saving a History Entry', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));
    await user.click(screen.getByRole('button', { name: /Start Exam/i }));

    const q1 = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));

    await user.click(screen.getByRole('button', { name: /^Discard$/i }));
    await user.click(screen.getByRole('button', { name: /Discard Attempt/i }));

    // Returned to SetupView, active attempt cleared, History stays empty
    expect(screen.getByRole('heading', { name: /Exam Engine/i })).toBeInTheDocument();
    expect(loadActiveAttempt()).toBeNull();
    const history = await listHistory();
    expect(history.entries).toHaveLength(0);
  });

  it('shows validation issues for malformed pasted JSON and opens the Extraction Prompt modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Open Extraction Prompt modal
    await user.click(screen.getByRole('button', { name: /Copy Extraction Prompt/i }));
    expect(screen.getByText(/OUTPUT FORMAT/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close$/i }));

    // Switch to Paste JSON tab and submit invalid JSON schema
    await user.click(screen.getByRole('tab', { name: /Paste JSON/i }));
    const textarea = screen.getByLabelText(/Paste Exam JSON/i);
    fireEvent.change(textarea, {
      target: { value: '{"examTitle": "", "durationMinutes": 0}' },
    });
    await user.click(screen.getByRole('button', { name: /Parse & Preview/i }));

    const alert = screen.getByRole('alert', { name: /Exam validation errors/i });
    expect(
      within(alert).getByText(/examTitle must be a non-empty string\./i),
    ).toBeInTheDocument();
    expect(
      within(alert).getByText(/durationMinutes must be a positive number/i),
    ).toBeInTheDocument();
    expect(
      within(alert).getByText(/questions must be a non-empty array\./i),
    ).toBeInTheDocument();
  });

  it('supports Retake Exam from ResultView and History Review + Clear All on SetupView', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Complete one Attempt
    await user.click(screen.getByRole('button', { name: /Load 8-Question Demo Exam/i }));
    await user.click(screen.getByRole('button', { name: /Start Exam/i }));
    const q1 = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));
    await user.click(screen.getByRole('button', { name: /Submit Exam/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));

    // Retake Exam immediately launches a fresh Attempt with cleared Answers
    await user.click(screen.getByRole('button', { name: /Retake Exam/i }));
    expect(screen.getByText(/Answered:/i)).toHaveTextContent('Answered: 0 / 8');

    // Discard second Attempt to go back to SetupView and check History Entry
    await user.click(screen.getByRole('button', { name: /^Discard$/i }));
    await user.click(screen.getByRole('button', { name: /Discard Attempt/i }));

    const historyPanel = screen.getByRole('complementary', { name: /Recent History/i });
    await waitFor(() => {
      expect(within(historyPanel).getByText(SAMPLE_EXAM.examTitle)).toBeInTheDocument();
    });

    // Review from History reopens ResultView
    await user.click(within(historyPanel).getByRole('button', { name: /^Review$/i }));
    expect(screen.getByRole('region', { name: /Score Summary/i })).toBeInTheDocument();

    // Load New Exam returns to SetupView and Clear All empties History
    await user.click(screen.getByRole('button', { name: /Load New Exam/i }));
    const refreshedPanel = screen.getByRole('complementary', { name: /Recent History/i });
    await user.click(within(refreshedPanel).getByRole('button', { name: /Clear All/i }));
    await user.click(screen.getByRole('button', { name: /Clear All History/i }));

    await waitFor(() => {
      expect(within(refreshedPanel).getByText(/No completed Attempts yet/i)).toBeInTheDocument();
    });
  });

  it('auto-submits when live timer reaches 00:00', async () => {
    vi.useFakeTimers();
    const baseTime = new Date('2026-12-09T12:00:00Z').getTime();
    vi.setSystemTime(baseTime);

    saveActiveAttempt({
      attemptId: 'live-timer-attempt',
      exam: SAMPLE_EXAM,
      overrides: { durationMinutes: 1, negativeMark: 0.25, optionLabelStyle: 'auto' },
      startedAt: baseTime,
      endsAt: baseTime + 2_000, // 2 seconds left
      answers: { 1: 0 },
      flaggedIds: [],
    });

    render(<App />);
    expect(screen.getByRole('timer', { name: /Time remaining/i })).toHaveTextContent('00:02');

    await act(async () => {
      vi.advanceTimersByTime(2_500);
    });

    vi.useRealTimers();

    expect(
      screen.getByText(/submitted automatically when the timer reached 00:00/i),
    ).toBeInTheDocument();
    expect(loadActiveAttempt()).toBeNull();
  });
});
