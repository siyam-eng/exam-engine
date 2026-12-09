import 'fake-indexeddb/auto';
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { TEST_DU_EXAM } from './test/fixtures';
import {
  clearActiveAttempt,
  clearActiveResult,
  loadActiveAttempt,
  saveActiveAttempt,
} from './storage/activeAttempt';
import { clearCustomExams, listCustomExams } from './storage/customExamsDb';
import { clearHistory, listHistory } from './storage/historyDb';

async function importTestExamViaModal(
  user: ReturnType<typeof userEvent.setup>,
  exam = TEST_DU_EXAM,
) {
  await user.click(screen.getByRole('button', { name: /Add Exam/i }));
  const addDialog = screen.getByRole('dialog', { name: /Add Exam/i });
  await user.click(within(addDialog).getByRole('tab', { name: /Paste JSON/i }));
  const textarea = within(addDialog).getByLabelText(/Paste Exam JSON/i);
  fireEvent.change(textarea, {
    target: { value: JSON.stringify(exam) },
  });
  await user.click(within(addDialog).getByRole('button', { name: /Save & Preview/i }));
  return await screen.findByRole('dialog', { name: /Start Exam/i });
}

describe('Exam Engine UI integration', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearActiveAttempt();
    clearActiveResult();
    await clearHistory();
    await clearCustomExams();
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders Exams as the main section without Demo Exam, shows all 7 Focus Exams, and filters by Subject', async () => {
    const user = userEvent.setup();
    render(<App />);

    // No Demo Exam button anywhere
    expect(screen.queryByText(/Demo Exam/i)).not.toBeInTheDocument();
    // Custom JSON loader is hidden until Add Exam in the menu bar is clicked
    expect(screen.queryByRole('dialog', { name: /Add Exam/i })).not.toBeInTheDocument();

    const library = screen.getByRole('region', { name: /Exams Library/i });
    expect(within(library).getByText('Focus Bangla Paper Final 01')).toBeInTheDocument();
    expect(within(library).getByText('Focus Bangla Paper Final 02')).toBeInTheDocument();
    expect(within(library).getByText('Focus English Paper Final 01')).toBeInTheDocument();
    expect(within(library).getByText('Focus English Paper Final 02')).toBeInTheDocument();
    expect(within(library).getByText('Focus English Subject Final')).toBeInTheDocument();
    expect(
      within(library).getByText('Focus GK Paper Final 01 (বাংলাদেশ বিষয়াবলি)'),
    ).toBeInTheDocument();
    expect(
      within(library).getByText('Focus GK Paper Final 02 (আন্তর্জাতিক বিষয়াবলি)'),
    ).toBeInTheDocument();

    // Rich card metadata visible upfront
    expect(within(library).getAllByText(/· 45 min/i)).toHaveLength(5);
    expect(within(library).getAllByText(/· 80 min/i)).toHaveLength(2);

    // Filter pills filter Exams accurately
    const filters = screen.getByRole('group', { name: /Filter Exams by Subject/i });
    await user.click(within(filters).getByRole('button', { name: /^English/i }));
    expect(within(library).getByText('Focus English Subject Final')).toBeInTheDocument();
    expect(within(library).queryByText('Focus Bangla Paper Final 01')).not.toBeInTheDocument();

    await user.click(within(filters).getByRole('button', { name: /^General Knowledge/i }));
    expect(
      within(library).getByText('Focus GK Paper Final 01 (বাংলাদেশ বিষয়াবলি)'),
    ).toBeInTheDocument();
    expect(within(library).queryByText('Focus English Subject Final')).not.toBeInTheDocument();

    await user.click(within(filters).getByRole('button', { name: /^All/i }));
    expect(within(library).getByText('Focus Bangla Paper Final 01')).toBeInTheDocument();
  });

  it('imports a Custom Exam via menu bar Add Exam modal, persists it in IndexedDB across reloads, and supports Delete', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    // Open Add Exam modal, paste valid JSON, saves to IndexedDB & opens Start Exam modal
    const startModal = await importTestExamViaModal(user);
    expect(screen.queryByRole('dialog', { name: /Add Exam/i })).not.toBeInTheDocument();
    expect(within(startModal).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();

    // Dismiss Start Exam modal -> Custom Exam card is visible in Exams Library + Custom pill
    await user.click(within(startModal).getByRole('button', { name: /^Cancel$/i }));
    const library = screen.getByRole('region', { name: /Exams Library/i });
    expect(within(library).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();

    const filters = screen.getByRole('group', { name: /Filter Exams by Subject/i });
    expect(within(filters).getByRole('button', { name: /^Custom/i })).toBeInTheDocument();

    // Multi-subject Custom Exam appears under Custom AND Bangla
    await user.click(within(filters).getByRole('button', { name: /^Custom/i }));
    expect(within(library).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    expect(within(library).queryByText('Focus Bangla Paper Final 01')).not.toBeInTheDocument();

    await user.click(within(filters).getByRole('button', { name: /^Bangla/i }));
    expect(within(library).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    expect(within(library).getByText('Focus Bangla Paper Final 01')).toBeInTheDocument();

    // Persisted across reload (remount)
    firstRender.unmount();
    render(<App />);
    const reloadedLibrary = screen.getByRole('region', { name: /Exams Library/i });
    await waitFor(() => {
      expect(within(reloadedLibrary).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    });

    // Delete Custom Exam via confirmation modal
    await user.click(
      within(reloadedLibrary).getByRole('button', {
        name: `Delete Custom Exam ${TEST_DU_EXAM.examTitle}`,
      }),
    );
    const deleteDialog = screen.getByRole('dialog', { name: /Delete Custom Exam\?/i });
    await user.click(within(deleteDialog).getByRole('button', { name: /Delete Custom Exam/i }));

    await waitFor(async () => {
      expect(within(reloadedLibrary).queryByText(TEST_DU_EXAM.examTitle)).not.toBeInTheDocument();
      const stored = await listCustomExams();
      expect(stored.exams).toHaveLength(0);
    });
  });

  it('opens Start Exam modal from a Focus Exam card, applies overrides, starts Attempt, and enforces strict Answer Isolation', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    const startModal = await importTestExamViaModal(user);
    expect(within(startModal).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    expect(within(startModal).getByText(/Bangla/i)).toBeInTheDocument();
    expect(within(startModal).getByText(/English/i)).toBeInTheDocument();
    expect(within(startModal).getByText(/General Knowledge/i)).toBeInTheDocument();

    // Edit overrides: duration = 12, negativeMark = 0.33
    const durationInput = within(startModal).getByLabelText(/Duration \(minutes\)/i);
    const negInput = within(startModal).getByLabelText(/Negative Mark per Wrong Answer/i);
    await user.clear(durationInput);
    await user.type(durationInput, '12');
    await user.clear(negInput);
    await user.type(negInput, '0.33');

    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));

    // Active ExamView rendered with overridden Negative Mark
    expect(screen.getByRole('heading', { name: TEST_DU_EXAM.examTitle })).toBeInTheDocument();
    expect(screen.getByText('-0.33')).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: /Time remaining/i })).toHaveTextContent(/12:00|11:59/);

    // Shared passage p1 rendered ONCE above Q3 and Q4
    expect(
      screen.getAllByText(/Public libraries have long served as quiet equalizers/i),
    ).toHaveLength(1);

    // STRICT ANSWER ISOLATION
    for (const q of TEST_DU_EXAM.questions) {
      if (q.explanation) {
        expect(container.innerHTML).not.toContain(q.explanation);
      }
    }
    expect(container.innerHTML).not.toContain('correctIndex');
    expect(screen.queryByText(/^Explanation$/)).not.toBeInTheDocument();
  });

  it('loads preloaded Focus English Subject Final via card click and opens Start Exam modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    const library = screen.getByRole('region', { name: /Exams Library/i });
    await user.click(within(library).getByRole('button', { name: /Focus English Subject Final/i }));

    const startModal = await screen.findByRole('dialog', { name: /Start Exam/i });
    expect(within(startModal).getByText('Focus English Subject Final')).toBeInTheDocument();
    expect(within(startModal).getByText(/Questions/i)).toHaveTextContent('60 Questions');
    expect(within(startModal).getByLabelText(/Duration \(minutes\)/i)).toHaveValue(45);
  });

  it('supports Option selection, Clear Selection, Flag toggle, Option label style switch, and cross-Subject Palette jump', async () => {
    const user = userEvent.setup();
    render(<App />);

    const startModal = await importTestExamViaModal(user);
    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));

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
    expect(within(q1Card).getByText('Option ক:')).toBeInTheDocument();
    const q3Card = screen.getByRole('article', { name: 'Question 3' });
    expect(within(q3Card).getByText('Option A:')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'A-D' }));
    expect(within(q1Card).getByText('Option A:')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'ক-ঘ' }));
    expect(within(q3Card).getByText('Option ক:')).toBeInTheDocument();

    // Filter to Bangla tab only -> Q3 (English) is hidden
    const tablist = screen.getByRole('tablist', { name: /Filter Questions by Subject/i });
    await user.click(within(tablist).getByRole('tab', { name: /Bangla/i }));
    expect(screen.queryByRole('article', { name: 'Question 3' })).not.toBeInTheDocument();

    // Click Question 3 in desktop Palette -> switches Subject tab back to All & scrolls Q3 into view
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

    const startModal = await importTestExamViaModal(user);
    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));

    const q1Card = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1Card).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));
    await user.click(within(q1Card).getByRole('button', { name: /^Flag$/i }));

    const saved = loadActiveAttempt();
    expect(saved?.answers[1]).toBe(0);
    expect(saved?.flaggedIds).toEqual([1]);

    firstRender.unmount();
    render(<App />);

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
    saveActiveAttempt({
      attemptId: 'expired-attempt-1',
      exam: TEST_DU_EXAM,
      overrides: { durationMinutes: 10, negativeMark: 0.25, optionLabelStyle: 'auto' },
      startedAt: now - 15 * 60_000,
      endsAt: now - 5 * 60_000,
      answers: { 1: 0, 2: 1 },
      flaggedIds: [2],
    });

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    expect(
      screen.getByText(/The wall-clock Deadline passed while you were away/i),
    ).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: /Score Summary/i });
    expect(within(summary).getByText('0.75')).toBeInTheDocument();
    expect(within(summary).getByText('10:00')).toBeInTheDocument();

    await waitFor(async () => {
      expect(loadActiveAttempt()).toBeNull();
      const history = await listHistory();
      expect(history.entries).toHaveLength(1);
      expect(history.entries[0].autoSubmittedReason).toBe('expired-on-reload');
      expect(history.entries[0].timeTakenSeconds).toBe(600);
    });
  });

  it('runs full Submit flow, persists History, opens Practice Wrong & Unanswered in Start Exam modal, and navigates History tab', async () => {
    const user = userEvent.setup();
    render(<App />);

    const startModal = await importTestExamViaModal(user);
    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));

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

    await user.click(screen.getByRole('button', { name: /Submit Exam/i }));
    expect(screen.getByText(/5 Unanswered Questions/i)).toBeInTheDocument();
    expect(screen.getByText(/1 Flagged Question/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));

    const summary = screen.getByRole('region', { name: /Score Summary/i });
    expect(within(summary).getByText('1.75')).toBeInTheDocument();
    expect(within(summary).getByText('66.67%')).toBeInTheDocument();

    const breakdownTable = screen.getByRole('table');
    expect(within(breakdownTable).getByText('Bangla')).toBeInTheDocument();
    expect(within(breakdownTable).getByText('English')).toBeInTheDocument();
    expect(within(breakdownTable).getByText('General Knowledge')).toBeInTheDocument();

    expect(screen.getByText(/বিখ্যাত দেশাত্মবোধক গান/i)).toBeInTheDocument();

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

    await waitFor(async () => {
      const history = await listHistory();
      expect(history.entries).toHaveLength(1);
      expect(history.entries[0].result.netScore).toBe(1.75);
    });

    // Click "Practice Wrong & Unanswered (6)" -> opens Start Retry Attempt modal with 8 min
    await user.click(
      screen.getByRole('button', { name: /Practice Wrong & Unanswered \(6\)/i }),
    );

    const retryDialog = await screen.findByRole('dialog', { name: /Start Retry Attempt/i });
    expect(
      within(retryDialog).getByText(/Retry: Wrong & Unanswered Questions/i),
    ).toBeInTheDocument();
    expect(within(retryDialog).getByText(`${TEST_DU_EXAM.examTitle} (Retry)`)).toBeInTheDocument();
    expect(within(retryDialog).getByLabelText(/Duration \(minutes\)/i)).toHaveValue(8);

    // Dismiss Retry modal, switch to History tab via menu bar, verify saved entry
    await user.click(within(retryDialog).getByRole('button', { name: /^Cancel$/i }));
    const navTabs = screen.getByRole('tablist', { name: /Workspace sections/i });
    await user.click(within(navTabs).getByRole('tab', { name: /History/i }));

    const historySection = screen.getByRole('region', { name: /Recent History/i });
    expect(within(historySection).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    expect(within(historySection).getByText(/1\.75 \/ 8/)).toBeInTheDocument();
  });

  it('displays em-dash (—) for Accuracy when submitting with 0 Questions Attempted and restores ResultView across reload', async () => {
    const user = userEvent.setup();
    const firstRender = render(<App />);

    const startModal = await importTestExamViaModal(user);
    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));

    await user.click(screen.getByRole('button', { name: /Submit Exam/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));

    const summary = screen.getByRole('region', { name: /Score Summary/i });
    expect(within(summary).getByText('—')).toBeInTheDocument();
    expect(within(summary).getByText('0 attempted')).toBeInTheDocument();

    firstRender.unmount();
    render(<App />);
    expect(screen.getByRole('region', { name: /Score Summary/i })).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('discards an active Attempt without saving a History Entry', async () => {
    const user = userEvent.setup();
    render(<App />);

    const startModal = await importTestExamViaModal(user);
    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));

    const q1 = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));

    await user.click(screen.getByRole('button', { name: /^Discard$/i }));
    await user.click(screen.getByRole('button', { name: /Discard Attempt/i }));

    expect(screen.getByRole('heading', { name: /Exam Engine/i })).toBeInTheDocument();
    expect(loadActiveAttempt()).toBeNull();
    const history = await listHistory();
    expect(history.entries).toHaveLength(0);
  });

  it('shows validation issues inside Add Exam modal for malformed pasted JSON and opens Extraction Prompt modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Open Extraction Prompt modal from menu bar
    await user.click(screen.getByRole('button', { name: /Copy Extraction Prompt/i }));
    expect(screen.getByText(/OUTPUT FORMAT/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close$/i }));

    // Open Add Exam modal from menu bar, switch to Paste JSON, and submit invalid JSON
    await user.click(screen.getByRole('button', { name: /Add Exam/i }));
    const addDialog = screen.getByRole('dialog', { name: /Add Exam/i });
    await user.click(within(addDialog).getByRole('tab', { name: /Paste JSON/i }));
    const textarea = within(addDialog).getByLabelText(/Paste Exam JSON/i);
    fireEvent.change(textarea, {
      target: { value: '{"examTitle": "", "durationMinutes": 0}' },
    });
    await user.click(within(addDialog).getByRole('button', { name: /Save & Preview/i }));

    const alert = within(addDialog).getByRole('alert', { name: /Exam validation errors/i });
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

  it('supports Retake Exam from ResultView, History Review/Retake/Clear All via menu bar, and Back to Exams', async () => {
    const user = userEvent.setup();
    render(<App />);

    const startModal = await importTestExamViaModal(user);
    await user.click(within(startModal).getByRole('button', { name: /Start Exam/i }));
    const q1 = screen.getByRole('article', { name: 'Question 1' });
    await user.click(within(q1).getByRole('button', { name: /অতুলপ্রসাদ সেন/i }));
    await user.click(screen.getByRole('button', { name: /Submit Exam/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Submit/i }));

    // Retake Exam immediately launches a fresh Attempt with cleared Answers
    await user.click(screen.getByRole('button', { name: /Retake Exam/i }));
    expect(screen.getByText(/Answered:/i)).toHaveTextContent('Answered: 0 / 8');

    // Discard second Attempt to return to SetupView, switch to History tab
    await user.click(screen.getByRole('button', { name: /^Discard$/i }));
    await user.click(screen.getByRole('button', { name: /Discard Attempt/i }));

    const navTabs = screen.getByRole('tablist', { name: /Workspace sections/i });
    await user.click(within(navTabs).getByRole('tab', { name: /History/i }));

    const historySection = screen.getByRole('region', { name: /Recent History/i });
    await waitFor(() => {
      expect(within(historySection).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    });

    // Retake from History opens Start Exam modal
    await user.click(within(historySection).getByRole('button', { name: /^Retake$/i }));
    const retakeModal = await screen.findByRole('dialog', { name: /Start Exam/i });
    expect(within(retakeModal).getByText(TEST_DU_EXAM.examTitle)).toBeInTheDocument();
    await user.click(within(retakeModal).getByRole('button', { name: /^Cancel$/i }));

    // Review from History reopens ResultView
    await user.click(within(historySection).getByRole('button', { name: /^Review$/i }));
    expect(screen.getByRole('region', { name: /Score Summary/i })).toBeInTheDocument();

    // Back to Exams returns to SetupView -> switch to History tab and Clear All
    await user.click(screen.getByRole('button', { name: /Back to Exams/i }));
    const refreshedNav = screen.getByRole('tablist', { name: /Workspace sections/i });
    await user.click(within(refreshedNav).getByRole('tab', { name: /History/i }));
    const refreshedHistory = screen.getByRole('region', { name: /Recent History/i });
    await user.click(within(refreshedHistory).getByRole('button', { name: /Clear All/i }));
    await user.click(screen.getByRole('button', { name: /Clear All History/i }));

    await waitFor(() => {
      expect(
        within(refreshedHistory).getByText(/No completed Attempts yet/i),
      ).toBeInTheDocument();
    });
  });

  it('auto-submits when live timer reaches 00:00', async () => {
    vi.useFakeTimers();
    const baseTime = new Date('2026-12-09T12:00:00Z').getTime();
    vi.setSystemTime(baseTime);

    saveActiveAttempt({
      attemptId: 'live-timer-attempt',
      exam: TEST_DU_EXAM,
      overrides: { durationMinutes: 1, negativeMark: 0.25, optionLabelStyle: 'auto' },
      startedAt: baseTime,
      endsAt: baseTime + 2_000,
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
