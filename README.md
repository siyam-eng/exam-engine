# Exam Engine

Zero-backend, client-side timed MCQ practice application tailored for Dhaka University B-Unit admission tests (Bangla, English, and General Knowledge).

**Live site:** https://siyam-eng.github.io/exam-engine/

## Features

- **Preloaded Focus Exams**: 7 Focus DU B-Unit papers (Bangla, English with shared reading passages, and General Knowledge) bundled and lazy-loaded for every visitor.
- **Add Custom Exams**: Click **+ Add Exam** in the menu bar to upload or paste JSON exams locally (saved in your browser's IndexedDB), or use **Copy Extraction Prompt** to convert coaching PDFs with an LLM.
- **Exam Discipline**: Wall-clock countdown timer, automatic submission on expiration, strict Answer Isolation until submission, Clear Selection for negative marking, Question Flags, and refresh-safe progress recovery.
- **Detailed Review & Retry**: Net Score (`Correct × 1 − Wrong × Negative Mark`), Subject breakdown, filterable explanations, local Attempt History (last 15), and **Practice Wrong & Unanswered**.

## Local Development

```bash
pnpm install
pnpm dev
```

Useful checks:

```bash
pnpm typecheck
pnpm test:run
pnpm build
```

## Adding New Built-in Exams for All Users

1. Place any valid `.json` exam file under `src/data/exams/` (the app discovers `src/data/exams/*.json` automatically via `import.meta.glob`).
2. *(Optional)* Add its static card metadata (title, question count, duration, passage count) in `src/data/focusExams.ts` and update `src/data/data.test.ts` if you keep exact count assertions.
3. Run `pnpm typecheck && pnpm test:run`, commit, and push to `master` — the GitHub Actions workflow in `.github/workflows/deploy-pages.yml` automatically tests, builds, and redeploys GitHub Pages.
