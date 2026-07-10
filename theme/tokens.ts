import type { Locale } from '@/lib/format';
import type { Category, GivingType } from '@/lib/types';

export type ColorScheme = {
  bg: string;
  bgElevated: string;
  bgSurface: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  // accent: fills, progress bars, badge backgrounds, borders.
  // accentText: any gold TEXT, on any background.
  // Never use `accent` as a text color — accent (#DDA82C) on bg (#FBF8F4) is
  // 2.04:1, unreadable. The source design only ever placed gold on dark
  // surfaces, so this never surfaced there. accentText is darkened for
  // light backgrounds specifically; in dark mode it equals accent, which
  // already passes (9.26:1 on dark bg).
  accent: string;
  accentText: string;
  onAccent: string;
  border: string;
  success: string;
  danger: string;
  onDanger: string;
  progressTrack: string;
  progressFill: string;
};

// Sourced from the original design system's CSS variables. Light mode is NOT
// an inversion of dark — its primary is a deep forest green on warm cream,
// not a lightened version of the dark mode's mint.
export const colors: { light: ColorScheme; dark: ColorScheme } = {
  light: {
    bg: '#FBF8F4',
    bgElevated: '#FFFFFF',
    bgSurface: '#F6F2EA',
    textPrimary: '#13201B',
    // The source design defines only one muted-foreground color per mode —
    // textSecondary and textMuted are currently identical values. Kept as
    // separate token names because they represent distinct semantic roles
    // (e.g. secondary body copy vs. disabled/placeholder text) and will
    // likely diverge once a designer assigns them separate values.
    textSecondary: '#63746B',
    textMuted: '#63746B',
    primary: '#224F3C',
    onPrimary: '#FBF8F4',
    accent: '#DDA82C',
    // Darkened gold for text on light backgrounds. #8A6410 on #FBF8F4
    // measures 5.07:1 (WCAG AA for normal text requires 4.5:1) — clears the
    // bar as given, no further darkening needed.
    accentText: '#8A6410',
    onAccent: '#112C21',
    border: '#E5DED1',
    success: '#2C9661',
    danger: '#CE3A2A',
    onDanger: '#FFFFFF',
    progressTrack: '#E5DED1',
    progressFill: '#DDA82C',
  },
  dark: {
    bg: '#0E1512',
    bgElevated: '#202C27',
    bgSurface: '#1C2622',
    textPrimary: '#E7EFEB',
    // See the light-mode comment above — same source limitation applies here.
    textSecondary: '#91A199',
    textMuted: '#91A199',
    primary: '#5EBA8C',
    onPrimary: '#0B1E16',
    accent: '#E2B03C',
    // Equals accent — already passes at 9.26:1 on dark bg (#0E1512), so no
    // separate darkened value is needed in dark mode.
    accentText: '#E2B03C',
    onAccent: '#0B1E16',
    border: '#2D3934',
    success: '#3DB87A',
    danger: '#C63E2F',
    // White on #C63E2F measures 5.08:1 — clears 4.5:1 comfortably.
    onDanger: '#FFFFFF',
    progressTrack: '#2D3934',
    progressFill: '#E2B03C',
  },
};

// Mode-independent — identical in light and dark.
export const categoryColors: Record<Category, string> = {
  medical: '#D7424E',
  food: '#E07E29',
  // 'water' is a category added in Session 1 (the archived water-well case)
  // — the original design system never assigned it a color, since the old
  // mocks filed water under 'food'. Reusing debt-relief's teal as a
  // placeholder; flag for design review before shipping.
  water: '#339991',
  education: '#4179C8',
  housing: '#755EBA',
  'debt-relief': '#339991',
  orphans: '#C0599D',
};

// Mode-independent, like categoryColors above. 'zakat' is deliberately
// absent here — Badge resolves zakat's giving-type color from the
// accent/accentText tokens instead, so it stays theme-aware and never
// uses accent itself as text (see components/Badge.tsx). Invented for
// this session; no source design assigned donation-type colors.
export const givingTypeColors: Record<Exclude<GivingType, 'zakat'>, string> = {
  sadaqah: '#3D7FA6',
  sadaqah_jariya: '#8659A6',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

// Base radius is 1.125rem (18px); the rest of the scale is derived from it.
export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

type ShadowStyle = {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
};

// Source uses a single tinted shadow color per mode, applied across three
// elevations (from the web build's box-shadow values: offset-y, blur-radius,
// negative spread, opacity). RN has no spread-radius equivalent, so the
// negative spread is dropped; shadowRadius approximates the CSS blur-radius
// at roughly half its value (a common CSS-blur-to-native-shadow conversion).
// Android's `elevation` has no direct blur/spread mapping either — the
// values below are a relative scale (soft < raised < shell) rather than a
// precise translation.
const SHADOW_COLOR_LIGHT = '#244236';
const SHADOW_COLOR_DARK = '#030C08';

function buildShadows(shadowColor: string): Record<'soft' | 'raised' | 'shell', ShadowStyle> {
  return {
    // web: 0 10px 30px -18px, opacity .45
    soft: {
      shadowColor,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.45,
      shadowRadius: 15,
      elevation: 4,
    },
    // web: 0 18px 42px -20px, opacity .55
    raised: {
      shadowColor,
      shadowOffset: { width: 0, height: 18 },
      shadowOpacity: 0.55,
      shadowRadius: 21,
      elevation: 8,
    },
    // web: 0 24px 60px -24px, opacity .50
    shell: {
      shadowColor,
      shadowOffset: { width: 0, height: 24 },
      shadowOpacity: 0.5,
      shadowRadius: 30,
      elevation: 16,
    },
  };
}

export const shadows: {
  light: Record<'soft' | 'raised' | 'shell', ShadowStyle>;
  dark: Record<'soft' | 'raised' | 'shell', ShadowStyle>;
} = {
  light: buildShadows(SHADOW_COLOR_LIGHT),
  dark: buildShadows(SHADOW_COLOR_DARK),
};

// Confirmed from source. Cairo is available via @expo-google-fonts and is
// installed; IBM Plex Sans Arabic is installed alongside it as the
// documented fallback (kept in case Cairo's glyph coverage proves
// insufficient for some Arabic text at runtime), not because Cairo itself
// was unavailable.
//
// Loaded in app/_layout.tsx via useFonts(), which holds the splash screen
// until they resolve — see that file for the load list.
export const fontFamilies = {
  latin: 'Inter',
  arabic: 'Cairo',
  arabicFallback: 'IBM Plex Sans Arabic',
} as const;

export type FontWeight = '400' | '500' | '600' | '700';

// @expo-google-fonts loads each weight as its OWN font family name (e.g.
// "Inter_700Bold", not "Inter" + fontWeight: '700') — RN ignores the
// `fontWeight` style prop for custom fonts, so the weight must be baked into
// the family name itself for bold/semibold text to actually render bold.
const WEIGHT_SUFFIX: Record<FontWeight, string> = {
  '400': 'Regular',
  '500': 'Medium',
  '600': 'SemiBold',
  '700': 'Bold',
};

// Cairo is only loaded at 400/600/700 (no 500) — the current typography
// scale never requests Cairo at 500, so this isn't exercised, but a future
// variant that does would silently fall back to the system font.
/** Components should call this rather than hardcoding a font family. */
export function fontFamily(locale: Locale, weight: FontWeight = '400'): string {
  const base = locale === 'ar' ? fontFamilies.arabic : fontFamilies.latin;
  return `${base}_${weight}${WEIGHT_SUFFIX[weight]}`;
}

type TypographyStyle = {
  fontSize: number;
  lineHeight: number;
  fontWeight: FontWeight;
  fontVariant?: ('tabular-nums' | 'lining-nums' | 'oldstyle-nums' | 'proportional-nums')[];
};

// The type scale itself has no source values (invented in Session 0) and
// stays invented — only the numeral variant's tabular-nums requirement below
// is sourced.
export const typography: Record<'display' | 'h1' | 'h2' | 'body' | 'caption' | 'numeral', TypographyStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  h2: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  // The source design explicitly used tabular figures for the count-up
  // counter, specifically so Arabic-Indic digits don't jitter horizontally
  // while animating. Not optional.
  numeral: { fontSize: 16, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
};

export const motion = {
  fast: 120, // press feedback
  base: 400, // fade-up
  slow: 500,
  // cubic-bezier(0.22, 1, 0.36, 1) control points, for entrances. Use with
  // e.g. Easing.bezier(...motion.easing.entrance) from react-native-reanimated.
  easing: {
    entrance: [0.22, 1, 0.36, 1] as const,
  },
  pressScale: 0.96,
} as const;
