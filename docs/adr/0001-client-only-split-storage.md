---
status: accepted
---

# Client-only split storage: localStorage for active Attempt, IndexedDB for History Entries

This application runs with zero backend, database, or authentication. We store the active Attempt (and current Result view pointer) synchronously in `localStorage` for instant, flicker-free reload recovery, while storing up to 15 full-snapshot History Entries (Exam + answers + results) in IndexedDB so large coaching exams with reading Passages never threaten `localStorage`'s ~5 MB quota.

## Considered Options

- **`localStorage` only with oldest-history eviction**: Simpler single API, but full Exam snapshots for 15 large Bangla/passage exams risk hitting quota limits and contending with active Attempt persistence.
- **IndexedDB only for everything**: Avoids split storage, but async reads on initial boot introduce loading flicker or race conditions during accidental reloads mid-Attempt.

## Consequences

- Active Attempt recovery on reload is synchronous and never blocked by History size.
- History Entries are capped at the 15 most recent completed Attempts (oldest evicted on write), and must degrade gracefully without breaking Result review if IndexedDB is unavailable (e.g., restricted private browsing).
