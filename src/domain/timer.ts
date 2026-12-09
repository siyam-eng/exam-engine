const WARNING_THRESHOLD_SECONDS = 300;
const SHORT_EXAM_MINUTES = 5;
const SHORT_EXAM_WARNING_RATIO = 0.2;

export function createDeadline(startedAt: number, durationMinutes: number): number {
  return startedAt + Math.round(durationMinutes * 60_000);
}

export function getRemainingSeconds(endsAt: number, now: number): number {
  const diffMs = endsAt - now;
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 1000);
}

export function isExpired(endsAt: number, now: number): boolean {
  return now >= endsAt;
}

export function isWarningWindow(
  remainingSeconds: number,
  durationMinutes: number,
): boolean {
  if (durationMinutes <= SHORT_EXAM_MINUTES) {
    const threshold = durationMinutes * 60 * SHORT_EXAM_WARNING_RATIO;
    return remainingSeconds < threshold;
  }
  return remainingSeconds < WARNING_THRESHOLD_SECONDS;
}

export function getTimeTakenSeconds(
  startedAt: number,
  submittedAt: number,
  durationMinutes: number,
): number {
  const maxSeconds = Math.max(0, Math.round(durationMinutes * 60));
  const elapsedSeconds = Math.max(0, Math.round((submittedAt - startedAt) / 1000));
  return Math.min(elapsedSeconds, maxSeconds);
}

export function formatMMSS(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  const paddedMins = String(mins).padStart(2, '0');
  const paddedSecs = String(secs).padStart(2, '0');
  return `${paddedMins}:${paddedSecs}`;
}
