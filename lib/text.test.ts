import { getInitials } from './text';

describe('getInitials', () => {
  it('returns the first grapheme of the first Arabic name', () => {
    expect(getInitials('أحمد حسن', 'ar')).toBe('أ');
  });

  it('returns the first letter of the first English name', () => {
    expect(getInitials('Ahmed Hassan', 'en')).toBe('A');
  });

  it('handles a single-word name', () => {
    expect(getInitials('Fatima', 'en')).toBe('F');
  });

  it('collapses extra whitespace before splitting', () => {
    expect(getInitials('  Ahmed   Hassan  ', 'en')).toBe('A');
  });

  it('returns an empty string for empty input', () => {
    expect(getInitials('', 'en')).toBe('');
  });

  it('falls back correctly when Intl.Segmenter is unavailable', () => {
    const original = Intl.Segmenter;
    Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true });
    try {
      expect(getInitials('أحمد حسن', 'ar')).toBe('أ');
      expect(getInitials('Ahmed Hassan', 'en')).toBe('A');
    } finally {
      Object.defineProperty(Intl, 'Segmenter', { value: original, configurable: true });
    }
  });
});
