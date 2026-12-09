import { Fragment, type ReactNode } from 'react';
import { parseInlineMarkup } from '../domain/markup';
import type { InlineToken } from '../domain/types';

export interface RichTextProps {
  text: string;
  className?: string;
}

function renderTokens(tokens: readonly InlineToken[], keyPrefix: string): ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'text':
        return <Fragment key={key}>{token.value}</Fragment>;
      case 'newline':
        return <br key={key} />;
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-slate-950">
            {renderTokens(token.children, key)}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {renderTokens(token.children, key)}
          </em>
        );
      case 'underline':
        return (
          <u key={key} className="underline decoration-2 underline-offset-4">
            {renderTokens(token.children, key)}
          </u>
        );
    }
  });
}

/**
 * XSS-safe renderer for Exam inline markup (ADR-0003).
 * Renders InlineToken[] purely as React nodes; never uses dangerouslySetInnerHTML.
 */
export function RichText({ text, className }: RichTextProps) {
  const tokens = parseInlineMarkup(text);
  return <span className={className}>{renderTokens(tokens, 'rt')}</span>;
}
