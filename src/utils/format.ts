export function formatScore(value: number): string {
  const safe = Object.is(value, -0) ? 0 : value;
  return Number.isInteger(safe) ? String(safe) : Number(safe.toFixed(2)).toString();
}

export function formatAccuracy(accuracy: number | null): string {
  if (accuracy === null) return '—';
  return `${Number.isInteger(accuracy) ? accuracy : Number(accuracy.toFixed(2))}%`;
}

export function formatTimestamp(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toLocaleString();
  }
}

export function getSubjectCounts(
  questions: readonly { subject: string }[],
): Array<{ subject: string; count: number }> {
  const counts = new Map<string, number>();
  for (const question of questions) {
    counts.set(question.subject, (counts.get(question.subject) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([subject, count]) => ({ subject, count }));
}
