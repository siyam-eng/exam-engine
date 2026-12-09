const SUBJECT_BADGE_STYLES: Record<string, string> = {
  Bangla: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  English: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'General Knowledge': 'bg-amber-50 text-amber-800 border-amber-200',
};

export function getSubjectBadgeClass(subject: string): string {
  return (
    SUBJECT_BADGE_STYLES[subject] ?? 'bg-slate-100 text-slate-700 border-slate-200'
  );
}
