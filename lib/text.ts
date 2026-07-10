import type { Locale } from './i18n';

// Reference bug this guards against: "أحمد حسن" rendered as "ي" (the final
// letter of the LAST name) because the display string was visually reversed
// and then indexed with name[0]. Always split on whitespace, take the first
// name, then take its first grapheme — never index the raw string directly.
function firstGrapheme(value: string, locale: Locale): string {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(locale, { granularity: 'grapheme' });
    const first = segmenter.segment(value)[Symbol.iterator]().next();
    if (!first.done) return first.value.segment;
  }
  // Fallback for runtimes without Intl.Segmenter (some Android/Hermes ICU
  // builds omit it): iterate by Unicode code point. This correctly handles
  // surrogate pairs but not base+combining-mark clusters, which is an
  // acceptable approximation for undiacritized names.
  return Array.from(value)[0] ?? '';
}

export function getInitials(fullName: string, locale: Locale): string {
  const firstName = fullName.trim().split(/\s+/)[0] ?? '';
  return firstGrapheme(firstName, locale);
}
