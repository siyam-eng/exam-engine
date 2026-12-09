import { describe, expect, it } from 'vitest';
import {
  BANGLA_OPTION_LABELS,
  LATIN_OPTION_LABELS,
  containsBangla,
  getOptionLabel,
  getOptionLabels,
} from './optionLabels';

describe('optionLabels', () => {
  it('detects Bangla Unicode characters accurately', () => {
    expect(containsBangla('বাংলা ভাষা')).toBe(true);
    expect(containsBangla('DU B-Unit ১৯৫২')).toBe(true);
    expect(containsBangla('English Grammar 101')).toBe(false);
    expect(containsBangla('')).toBe(false);
  });

  it('returns Bangla labels in auto mode when Question text, options, or subject contain Bangla Unicode', () => {
    const banglaQ = {
      subject: 'Bangla',
      question: 'রবীন্দ্রনাথ ঠাকুরের প্রথম প্রকাশিত কাব্যগ্রন্থ কোনটি?',
      options: ['কবিকাহিনী', 'বনফুল', 'সন্ধ্যাসংগীত', 'প্রভাতসংগীত'],
    };
    expect(getOptionLabels(banglaQ, 'auto')).toEqual(BANGLA_OPTION_LABELS);
    expect(getOptionLabel(0, banglaQ, 'auto')).toBe('ক');
    expect(getOptionLabel(4, banglaQ, 'auto')).toBe('ঙ');

    // Bangla only in options
    const banglaOptionQ = {
      subject: 'General Knowledge',
      question: 'Choose the Bangla term:',
      options: ['গণতন্ত্র', 'রাজতন্ত্র'],
    };
    expect(getOptionLabels(banglaOptionQ, 'auto')).toEqual(BANGLA_OPTION_LABELS);

    // Bangla only in subject
    const banglaSubjectQ = {
      subject: 'বাংলা',
      question: '1952?',
      options: ['Yes', 'No'],
    };
    expect(getOptionLabels(banglaSubjectQ, 'auto')).toEqual(BANGLA_OPTION_LABELS);
  });

  it('returns Latin labels in auto mode for purely English Questions', () => {
    const englishQ = {
      subject: 'English',
      question: 'Choose the correct synonym of __ubiquitous__.',
      options: ['Rare', 'Omnipresent', 'Fragile', 'Silent'],
    };
    expect(getOptionLabels(englishQ, 'auto')).toEqual(LATIN_OPTION_LABELS);
    expect(getOptionLabel(0, englishQ, 'auto')).toBe('A');
    expect(getOptionLabel(3, englishQ, 'auto')).toBe('D');
  });

  it('respects explicit bangla and latin style overrides regardless of content', () => {
    const englishQ = {
      subject: 'English',
      question: 'Pick one:',
      options: ['One', 'Two'],
    };
    const banglaQ = {
      subject: 'Bangla',
      question: 'একটি বাছাই করো:',
      options: ['এক', 'দুই'],
    };

    expect(getOptionLabels(englishQ, 'bangla')).toEqual(BANGLA_OPTION_LABELS);
    expect(getOptionLabels(banglaQ, 'latin')).toEqual(LATIN_OPTION_LABELS);
    expect(getOptionLabel(1, englishQ, 'bangla')).toBe('খ');
    expect(getOptionLabel(1, banglaQ, 'latin')).toBe('B');
  });
});
