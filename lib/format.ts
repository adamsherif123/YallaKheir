export type Locale = 'ar' | 'en';
export type NumeralSystem = 'auto' | 'latn' | 'arab';

export type FormatOptions = {
  numeralSystem?: NumeralSystem;
};

const BASE_LOCALE: Record<Locale, string> = {
  ar: 'ar-EG',
  en: 'en-US',
};

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function toArabicIndicDigits(input: string): string {
  return input.replace(/[0-9]/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)]);
}

function resolveNumberingSystem(locale: Locale, preference?: NumeralSystem): 'latn' | 'arab' {
  if (preference && preference !== 'auto') return preference;
  return locale === 'ar' ? 'arab' : 'latn';
}

// Some Hermes/ICU builds (notably on Android, whose bundled ICU is smaller than
// iOS's) silently ignore the `-u-nu-` numbering system extension. Self-heal by
// detecting ASCII digits in an "arab" result and substituting manually, rather
// than pulling in a full @formatjs Intl polyfill for one edge case.
function formatWithNumberingSystem(
  value: number,
  locale: Locale,
  numberingSystem: 'latn' | 'arab',
  options: Intl.NumberFormatOptions,
): string {
  const localeTag = `${BASE_LOCALE[locale]}-u-nu-${numberingSystem}`;
  const formatted = new Intl.NumberFormat(localeTag, options).format(value);
  if (numberingSystem === 'arab' && /[0-9]/.test(formatted) && !/[٠-٩]/.test(formatted)) {
    return toArabicIndicDigits(formatted);
  }
  return formatted;
}

function formatDateWithNumberingSystem(
  date: Date,
  locale: Locale,
  numberingSystem: 'latn' | 'arab',
  options: Intl.DateTimeFormatOptions,
): string {
  const localeTag = `${BASE_LOCALE[locale]}-u-nu-${numberingSystem}`;
  const formatted = new Intl.DateTimeFormat(localeTag, options).format(date);
  if (numberingSystem === 'arab' && /[0-9]/.test(formatted) && !/[٠-٩]/.test(formatted)) {
    return toArabicIndicDigits(formatted);
  }
  return formatted;
}

export function formatNumber(value: number, locale: Locale, opts?: FormatOptions): string {
  const numberingSystem = resolveNumberingSystem(locale, opts?.numeralSystem);
  return formatWithNumberingSystem(value, locale, numberingSystem, {});
}

export function formatPercent(fraction: number, locale: Locale, opts?: FormatOptions): string {
  const numberingSystem = resolveNumberingSystem(locale, opts?.numeralSystem);
  return formatWithNumberingSystem(fraction, locale, numberingSystem, {
    style: 'percent',
    maximumFractionDigits: 0,
  });
}

export function formatCurrency(piastres: number, locale: Locale, opts?: FormatOptions): string {
  const numberingSystem = resolveNumberingSystem(locale, opts?.numeralSystem);
  const amount = toEGP(piastres);
  const formattedAmount = formatWithNumberingSystem(amount, locale, numberingSystem, {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return locale === 'ar' ? `${formattedAmount} ج.م` : `EGP ${formattedAmount}`;
}

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isDateOnly(iso: string): boolean {
  return DATE_ONLY_PATTERN.test(iso);
}

// Date-only ISO strings ("2026-07-09") parse as UTC midnight. Formatting them
// with the default (local) time zone rolls the displayed date back a day for
// anyone west of UTC. Force timeZone: 'UTC' whenever the input had no time
// component so the calendar date shown always matches the string.
export function formatDate(iso: string, locale: Locale, opts?: FormatOptions): string {
  const numberingSystem = resolveNumberingSystem(locale, opts?.numeralSystem);
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' };
  if (isDateOnly(iso)) {
    options.timeZone = 'UTC';
  }
  return formatDateWithNumberingSystem(date, locale, numberingSystem, options);
}

export function startOfUTCDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

const RELATIVE_DAY_LABELS = {
  en: { one: 'day', other: 'days' },
  ar: { zero: 'يوم', one: 'يوم', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' },
} as const;

type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

// Some Hermes runtimes (observed: this project's iOS Expo Go build) don't
// implement Intl.PluralRules at all — `new Intl.PluralRules(...)` throws
// "undefined cannot be used as a constructor" rather than degrading
// gracefully like the numbering-system gap handled above. Feature-detect and
// fall back to a hand-rolled selector (English: one/other by n===1; Arabic:
// the standard CLDR rule) so this never crashes regardless of engine support.
function selectPluralCategory(locale: Locale, n: number): PluralCategory {
  if (typeof Intl.PluralRules === 'function') {
    return new Intl.PluralRules(BASE_LOCALE[locale]).select(n) as PluralCategory;
  }
  if (locale === 'en') {
    return n === 1 ? 'one' : 'other';
  }
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  const mod100 = n % 100;
  if (mod100 >= 3 && mod100 <= 10) return 'few';
  if (mod100 >= 11 && mod100 <= 99) return 'many';
  return 'other';
}

export function formatRelativeDays(iso: string, locale: Locale, opts?: FormatOptions): string {
  const target = new Date(iso);
  const now = new Date();
  const diffDays = Math.round((startOfUTCDay(target) - startOfUTCDay(now)) / 86_400_000);
  const absDays = Math.abs(diffDays);
  const number = formatNumber(absDays, locale, opts);
  const category = selectPluralCategory(locale, absDays);

  if (locale === 'ar') {
    const label = RELATIVE_DAY_LABELS.ar[category] ?? RELATIVE_DAY_LABELS.ar.other;
    return diffDays < 0 ? `منذ ${number} ${label}` : `متبقٍ ${number} ${label}`;
  }
  const label = category === 'one' ? RELATIVE_DAY_LABELS.en.one : RELATIVE_DAY_LABELS.en.other;
  return diffDays < 0 ? `${number} ${label} ago` : `${number} ${label} left`;
}

export function toPiastres(egp: number): number {
  // egp * 100 can land just under a .5 boundary due to float drift (e.g.
  // 1.005 * 100 === 100.49999999999999), which would round down incorrectly.
  // toFixed(2) on the scaled value snaps it back before rounding.
  return Math.round(Number((egp * 100).toFixed(2)));
}

export function toEGP(piastres: number): number {
  return piastres / 100;
}
