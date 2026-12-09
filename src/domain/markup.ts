import type { InlineToken } from './types';

function pushText(tokens: InlineToken[], value: string): void {
  if (value.length === 0) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === 'text') {
    last.value += value;
  } else {
    tokens.push({ type: 'text', value });
  }
}

function countRun(line: string, start: number, char: string): number {
  let end = start;
  while (end < line.length && line[end] === char) {
    end += 1;
  }
  return end - start;
}

function findSingleAsteriskClose(line: string, fromIndex: number): number {
  let idx = fromIndex;
  while (idx < line.length) {
    if (line[idx] === '*') {
      if (line[idx + 1] === '*') {
        idx += 2;
        continue;
      }
      return idx;
    }
    idx += 1;
  }
  return -1;
}

function findUnderlineClose(line: string, fromIndex: number): number {
  let idx = fromIndex;
  while (idx < line.length) {
    if (line[idx] === '_') {
      const runLen = countRun(line, idx, '_');
      if (runLen === 2) {
        return idx;
      }
      // Skip single underscores and 3+ underscore fill-in-the-blank runs
      idx += runLen;
      continue;
    }
    idx += 1;
  }
  return -1;
}

function parseLine(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;

  while (i < line.length) {
    // 1. **bold** (leave 4+ consecutive asterisks as literal text)
    if (line.startsWith('**', i)) {
      const runLen = countRun(line, i, '*');
      if (runLen >= 4) {
        pushText(tokens, line.slice(i, i + runLen));
        i += runLen;
        continue;
      }
      const closeIdx = line.indexOf('**', i + 2);
      if (closeIdx > i + 2) {
        const inner = line.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          tokens.push({ type: 'bold', children: parseLine(inner) });
          i = closeIdx + 2;
          continue;
        }
      }
      pushText(tokens, '**');
      i += 2;
      continue;
    }

    // 2. __underline__ (ADR-0003: double underscore is ALWAYS underline; 3+ underscores are literal blanks)
    if (line.startsWith('__', i)) {
      const runLen = countRun(line, i, '_');
      if (runLen >= 3) {
        pushText(tokens, line.slice(i, i + runLen));
        i += runLen;
        continue;
      }
      const closeIdx = findUnderlineClose(line, i + 2);
      if (closeIdx > i + 2) {
        const inner = line.slice(i + 2, closeIdx);
        if (inner.trim().length > 0) {
          tokens.push({ type: 'underline', children: parseLine(inner) });
          i = closeIdx + 2;
          continue;
        }
      }
      pushText(tokens, '__');
      i += 2;
      continue;
    }

    // 3. *italic*
    if (line[i] === '*') {
      const closeIdx = findSingleAsteriskClose(line, i + 1);
      if (closeIdx > i + 1) {
        const inner = line.slice(i + 1, closeIdx);
        if (inner.trim().length > 0 && !/^\s/.test(inner) && !/\s$/.test(inner)) {
          tokens.push({ type: 'italic', children: parseLine(inner) });
          i = closeIdx + 1;
          continue;
        }
      }
      pushText(tokens, '*');
      i += 1;
      continue;
    }

    // Plain character
    pushText(tokens, line[i]);
    i += 1;
  }

  return tokens;
}

/**
 * XSS-safe custom inline tokenizer per ADR-0003.
 * Supports newlines (\n), **bold**, *italic*, and __underline__ (never raw HTML).
 */
export function parseInlineMarkup(input: string): InlineToken[] {
  if (input.length === 0) return [];

  const normalized = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const tokens: InlineToken[] = [];

  lines.forEach((line, idx) => {
    if (idx > 0) {
      tokens.push({ type: 'newline' });
    }
    if (line.length > 0) {
      tokens.push(...parseLine(line));
    }
  });

  return tokens;
}
