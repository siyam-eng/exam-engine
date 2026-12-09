import { describe, expect, it } from 'vitest';
import {
  createDeadline,
  formatMMSS,
  getRemainingSeconds,
  getTimeTakenSeconds,
  isExpired,
  isWarningWindow,
} from './timer';

describe('timer utilities (ADR-0002 wall-clock Deadline)', () => {
  it('creates an absolute wall-clock Deadline from startedAt and durationMinutes', () => {
    const startedAt = 1_700_000_000_000;
    expect(createDeadline(startedAt, 45)).toBe(startedAt + 45 * 60_000);
    expect(createDeadline(startedAt, 1.5)).toBe(startedAt + 90_000);
  });

  it('computes remaining seconds and expiry consistently at boundaries', () => {
    const startedAt = 1_000_000;
    const endsAt = createDeadline(startedAt, 1); // +60_000 => 1_060_000

    expect(getRemainingSeconds(endsAt, startedAt)).toBe(60);
    expect(isExpired(endsAt, startedAt)).toBe(false);

    // 100ms before deadline -> still 1 second remaining, not expired
    expect(getRemainingSeconds(endsAt, endsAt - 100)).toBe(1);
    expect(isExpired(endsAt, endsAt - 100)).toBe(false);

    // Exact deadline -> 0 remaining, expired
    expect(getRemainingSeconds(endsAt, endsAt)).toBe(0);
    expect(isExpired(endsAt, endsAt)).toBe(true);

    // Past deadline (e.g., reopened tab after 10 minutes) -> clamped at 0, expired
    expect(getRemainingSeconds(endsAt, endsAt + 600_000)).toBe(0);
    expect(isExpired(endsAt, endsAt + 600_000)).toBe(true);
  });

  it('detects warning window (<300s for >5m exams, <20% for <=5m exams)', () => {
    // 45-minute exam: warning when < 300s
    expect(isWarningWindow(300, 45)).toBe(false);
    expect(isWarningWindow(299, 45)).toBe(true);
    expect(isWarningWindow(0, 45)).toBe(true);

    // 5-minute exam (<= 5m): 20% of 300s = 60s -> warning when < 60s
    expect(isWarningWindow(300, 5)).toBe(false);
    expect(isWarningWindow(60, 5)).toBe(false);
    expect(isWarningWindow(59, 5)).toBe(true);

    // 2-minute exam: 20% of 120s = 24s -> warning when < 24s
    expect(isWarningWindow(24, 2)).toBe(false);
    expect(isWarningWindow(23, 2)).toBe(true);
  });

  it('caps time taken at full duration when submitted after deadline', () => {
    const startedAt = 1_000_000;
    expect(getTimeTakenSeconds(startedAt, startedAt + 125_000, 45)).toBe(125);
    expect(getTimeTakenSeconds(startedAt, startedAt + 999 * 60_000, 45)).toBe(45 * 60);
    // Clock skew where submittedAt < startedAt clamps to 0
    expect(getTimeTakenSeconds(startedAt, startedAt - 5_000, 45)).toBe(0);
  });

  it('formats seconds as MM:SS cleanly', () => {
    expect(formatMMSS(0)).toBe('00:00');
    expect(formatMMSS(9)).toBe('00:09');
    expect(formatMMSS(65)).toBe('01:05');
    expect(formatMMSS(45 * 60)).toBe('45:00');
    expect(formatMMSS(125 * 60 + 3)).toBe('125:03');
    expect(formatMMSS(-12)).toBe('00:00');
  });
});
