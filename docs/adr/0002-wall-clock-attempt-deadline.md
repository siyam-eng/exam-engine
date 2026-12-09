---
status: accepted
---

# Wall-clock Deadline (`endsAt`) instead of paused `remainingSeconds`

An active Attempt persists an absolute wall-clock Deadline (`endsAt = startedAt + durationMinutes * 60_000`) rather than decrementing a saved `remainingSeconds` counter. Closing or backgrounding the browser tab does not pause the exam clock; if the Deadline has already passed when the student reopens the app, the Attempt auto-submits immediately using the saved Answers and records the full duration as time taken.

## Considered Options

- **Saved `remainingSeconds` decremented per tick**: Forgiving for phone calls or accidental tab closes, but allows pausing a timed test by closing the tab and drifts under browser background-tab timer throttling.

## Consequences

- Matches real timed DU B-Unit exam discipline and remains immune to browser `setInterval` throttling in background tabs.
- Because reloads auto-resume straight into an active Attempt without an intermediate prompt, the Exam screen must provide a confirmed "Discard Attempt" action so accidental starts can be aborted without polluting History.
