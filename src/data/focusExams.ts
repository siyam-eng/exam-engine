import { parseExamJson, validateExamData } from '../domain/parser';
import type { ParseExamResult } from '../domain/types';

export interface FocusExamMeta {
  slug: string;
  label: string;
  subjectGroup: string;
  subjects: string[];
  questionCount?: number;
  durationMinutes?: number;
  passageCount?: number;
}

export interface FocusExamRegistry {
  exams: readonly FocusExamMeta[];
  loadFocusExam: (slug: string) => Promise<ParseExamResult>;
}

interface StaticExamCatalogEntry {
  label: string;
  subjectGroup: string;
  subjects: string[];
  questionCount: number;
  durationMinutes: number;
  passageCount: number;
}

const KNOWN_FOCUS_CATALOG: Record<string, StaticExamCatalogEntry> = {
  'bangla-paper-final-1': {
    label: 'Focus Bangla Paper Final 01',
    subjectGroup: 'Bangla',
    subjects: ['Bangla'],
    questionCount: 60,
    durationMinutes: 45,
    passageCount: 0,
  },
  'bangla-paper-final-2': {
    label: 'Focus Bangla Paper Final 02',
    subjectGroup: 'Bangla',
    subjects: ['Bangla'],
    questionCount: 60,
    durationMinutes: 45,
    passageCount: 0,
  },
  'english-paper-final-1': {
    label: 'Focus English Paper Final 01',
    subjectGroup: 'English',
    subjects: ['English'],
    questionCount: 60,
    durationMinutes: 45,
    passageCount: 1,
  },
  'english-paper-final-2': {
    label: 'Focus English Paper Final 02',
    subjectGroup: 'English',
    subjects: ['English'],
    questionCount: 60,
    durationMinutes: 45,
    passageCount: 1,
  },
  'english-subject-final': {
    label: 'Focus English Subject Final',
    subjectGroup: 'English',
    subjects: ['English'],
    questionCount: 60,
    durationMinutes: 45,
    passageCount: 1,
  },
  'gk-paper-final-1': {
    label: 'Focus GK Paper Final 01 (বাংলাদেশ বিষয়াবলি)',
    subjectGroup: 'General Knowledge',
    subjects: ['General Knowledge'],
    questionCount: 100,
    durationMinutes: 80,
    passageCount: 0,
  },
  'gk-paper-final-2': {
    label: 'Focus GK Paper Final 02 (আন্তর্জাতিক বিষয়াবলি)',
    subjectGroup: 'General Knowledge',
    subjects: ['General Knowledge'],
    questionCount: 100,
    durationMinutes: 80,
    passageCount: 0,
  },
};

const SUBJECT_ORDER: Record<string, number> = {
  Bangla: 0,
  English: 1,
  'General Knowledge': 2,
};

function extractSlugFromPath(modulePath: string): string {
  const filename = modulePath.split('/').pop() ?? modulePath;
  return filename.replace(/\.json$/i, '');
}

function inferSubjectGroup(slug: string): string {
  const lower = slug.toLowerCase();
  if (lower.startsWith('bangla') || lower.includes('-bangla')) {
    return 'Bangla';
  }
  if (lower.startsWith('eng') || lower.includes('-eng')) {
    return 'English';
  }
  if (lower.startsWith('gk') || lower.includes('general-knowledge')) {
    return 'General Knowledge';
  }
  return 'Other';
}

function formatSlugLabel(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((token) => {
      const lower = token.toLowerCase();
      if (lower === 'gk') return 'GK';
      if (lower === 'du') return 'DU';
      if (lower === 'eng') return 'English';
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function compareFocusExams(a: FocusExamMeta, b: FocusExamMeta): number {
  const rankA = SUBJECT_ORDER[a.subjectGroup] ?? 99;
  const rankB = SUBJECT_ORDER[b.subjectGroup] ?? 99;
  if (rankA !== rankB) return rankA - rankB;
  if (a.subjectGroup !== b.subjectGroup) {
    return a.subjectGroup.localeCompare(b.subjectGroup);
  }
  return a.slug.localeCompare(b.slug, undefined, { numeric: true });
}

export function createFocusExamRegistry(
  loaders: Record<string, () => Promise<unknown>>,
): FocusExamRegistry {
  const loaderBySlug = new Map<string, () => Promise<unknown>>();
  const metas: FocusExamMeta[] = [];

  for (const [modulePath, loader] of Object.entries(loaders)) {
    const slug = extractSlugFromPath(modulePath);
    if (!slug || loaderBySlug.has(slug)) continue;
    loaderBySlug.set(slug, loader);

    const known = KNOWN_FOCUS_CATALOG[slug];
    if (known) {
      metas.push({
        slug,
        label: known.label,
        subjectGroup: known.subjectGroup,
        subjects: known.subjects,
        questionCount: known.questionCount,
        durationMinutes: known.durationMinutes,
        passageCount: known.passageCount,
      });
    } else {
      const inferredGroup = inferSubjectGroup(slug);
      metas.push({
        slug,
        label: formatSlugLabel(slug),
        subjectGroup: inferredGroup,
        subjects: [inferredGroup],
      });
    }
  }

  metas.sort(compareFocusExams);

  async function loadFocusExam(slug: string): Promise<ParseExamResult> {
    const loader = loaderBySlug.get(slug);
    if (!loader) {
      return {
        ok: false,
        issues: [
          {
            path: 'root',
            message: `Focus Exam "${slug}" was not found.`,
          },
        ],
      };
    }

    let raw: unknown;
    try {
      raw = await loader();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        issues: [
          {
            path: 'root',
            message: `Failed to load Focus Exam "${slug}": ${detail}`,
          },
        ],
      };
    }

    if (typeof raw === 'string') {
      return parseExamJson(raw);
    }

    if (
      typeof raw === 'object' &&
      raw !== null &&
      'default' in raw &&
      typeof (raw as { default: unknown }).default === 'string'
    ) {
      return parseExamJson((raw as { default: string }).default);
    }

    if (typeof raw === 'object' && raw !== null && 'default' in raw) {
      return validateExamData((raw as { default: unknown }).default);
    }

    return validateExamData(raw);
  }

  return {
    exams: metas,
    loadFocusExam,
  };
}

const discoveredExamLoaders = import.meta.glob('./exams/*.json', {
  query: '?raw',
  import: 'default',
});

const defaultRegistry = createFocusExamRegistry(discoveredExamLoaders);

export const FOCUS_EXAMS: readonly FocusExamMeta[] = defaultRegistry.exams;

export function getFocusExams(): readonly FocusExamMeta[] {
  return defaultRegistry.exams;
}

export async function loadFocusExam(slug: string): Promise<ParseExamResult> {
  return defaultRegistry.loadFocusExam(slug);
}
