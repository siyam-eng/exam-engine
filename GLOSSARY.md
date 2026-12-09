# Exam Engine

A client-side timed MCQ practice environment tailored for Dhaka University B-Unit admission tests (Bangla, English, and General Knowledge).

## Language

**Exam**:
An immutable set of Questions, optional Passages, and default timing and Negative Mark rules loaded for practice.
_Avoid_: Paper, mock test, quiz, exam JSON

**Custom Exam**:
An Exam imported by the student and persisted locally alongside the preloaded Focus Exams until explicitly deleted.
_Avoid_: Uploaded exam, user paper

**Question**:
A single multiple-choice prompt belonging to one Subject, with two to five Options, one correct Option, and an optional Explanation.
_Avoid_: Item, MCQ, problem

**Option**:
One selectable answer choice within a Question, labeled in Bangla (`ক–ঙ`) or Latin (`A–E`) letters.
_Avoid_: Choice, answer choice, alternative

**Passage**:
A shared or standalone reading excerpt (such as an English comprehension text or Bangla stanza) referenced by one or more Questions.
_Avoid_: Context, stimulus, comprehension block

**Subject**:
The academic grouping attached to each Question (for example Bangla, English, or General Knowledge), used for filtering and score breakdowns.
_Avoid_: Section, category, topic

**Explanation**:
Optional post-submission rationale clarifying why the correct Option is right.
_Avoid_: Solution, hint, rationale

**Attempt**:
A single timed sitting of an Exam with its own active duration and Negative Mark overrides, Answers, Flags, Deadline, and final Net Score.
_Avoid_: Session, run, active exam, test-taking

**Retry Attempt**:
A focused Attempt derived from only the Wrong and Unanswered Questions of a completed Attempt, preloaded with a proportionally suggested duration editable before starting.
_Avoid_: Practice drill, error retake

**Answer**:
The Option currently selected by the student for a Question during an Attempt, which may be cleared back to Unanswered before submission.
_Avoid_: Response, pick, selection

**Flag**:
A reversible review marker placed on a Question during an Attempt so the student can revisit it before submitting.
_Avoid_: Bookmark, pin, mark for review

**Deadline**:
The wall-clock instant at which an active Attempt expires and is automatically submitted.
_Avoid_: Remaining time, countdown, timer budget

**Negative Mark**:
The score penalty deducted for each Wrong Answer (default `0.25`; `0` disables penalties).
_Avoid_: Penalty, deduction rate

**Net Score**:
The final numeric result of an Attempt: `Correct × 1 − Wrong × Negative Mark` (may be negative).
_Avoid_: Total score, marks, grade

**Accuracy**:
The percentage of Attempted Questions answered correctly (`Correct / Attempted × 100`), undefined when zero Questions were Attempted.
_Avoid_: Score percentage, hit rate

**Answer Isolation**:
The guarantee that correct Options and Explanations are never revealed to the student while an Attempt is in progress.
_Avoid_: Anti-cheat, answer hiding

**History Entry**:
A completed Attempt preserved locally alongside its full Exam snapshot so the student can reopen its detailed review or launch a fresh Attempt from it.
_Avoid_: Past result, log, archive record

**Extraction Prompt**:
The built-in instruction template a student copies into an LLM to convert coaching PDFs into a valid Exam.
_Avoid_: Converter prompt, PDF prompt
