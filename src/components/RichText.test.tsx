import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RichText } from './RichText';

describe('RichText (ADR-0003 XSS-safe inline markup)', () => {
  afterEach(() => {
    cleanup();
  });
  it('renders bold, italic, underline, and line breaks as semantic React elements', () => {
    const { container } = render(
      <RichText text={'Line 1 **bold** and *italic* and __underlined__\nLine 2'} />,
    );

    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelector('em')?.textContent).toBe('italic');
    const underline = container.querySelector('u');
    expect(underline?.textContent).toBe('underlined');
    expect(underline?.className).toContain('underline');
    expect(container.querySelectorAll('br')).toHaveLength(1);
  });

  it('preserves Bangla Unicode underlines and 3+ underscore fill-in-the-blank runs', () => {
    const { container } = render(
      <RichText text={'“__অর্ধচন্দ্র__” এবং শূন্যস্থান _____ পূরণ করুন।'} />,
    );

    expect(container.querySelector('u')?.textContent).toBe('অর্ধচন্দ্র');
    expect(container.textContent).toContain('_____');
  });

  it('never executes or injects raw HTML tags (XSS-safe by construction)', () => {
    const payload = '<script>alert("xss")</script><img src=x onerror=alert(1)><u>raw</u>';
    const { container } = render(<RichText text={payload} />);

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('u')).toBeNull();
    expect(container.textContent).toBe(payload);
  });
});
