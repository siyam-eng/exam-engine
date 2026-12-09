---
status: accepted
---

# Custom XSS-safe inline markup (`__underline__`) instead of standard Markdown

Question, Option, Passage, and Explanation text is rendered through a tiny custom inline parser supporting newlines (`\n`), `**bold**`, `*italic*`, and `__underline__` (rendered as `<u>`), with zero raw HTML rendering. Standard Markdown maps `__text__` to bold rather than underline, which clashes directly with DU B-Unit English questions asking about an underlined word or phrase.

## Considered Options

- **Standard Markdown (`react-markdown` or similar)**: Familiar ecosystem, but `__word__` renders as bold instead of underline, forcing raw `<u>` HTML tags (and HTML sanitization overhead) inside LLM-generated JSON.
- **Plain text only (newlines preserved)**: Simplest parser, but loses underline and emphasis cues critical to DU B-Unit grammar and vocabulary questions.

## Consequences

- Do not replace the inline renderer with a standard Markdown library without preserving `__underline__` semantics; existing Exams and the built-in Extraction Prompt depend on this exact contract.
- All text is rendered as React nodes with no `dangerouslySetInnerHTML`, keeping LLM-generated JSON XSS-safe by construction.
