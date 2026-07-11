import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useLocale } from '@/lib/i18n';
import { fontFamily, typography, type ColorScheme } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type TextVariant = keyof typeof typography;
export type TextColor = keyof ColorScheme;
// Only RTL-safe values: 'auto' already follows the text's own writing
// direction, 'center'/'justify' are symmetric. 'left'/'right' are banned by
// the local/no-physical-layout lint rule and deliberately not exposed here.
export type TextAlign = 'auto' | 'center' | 'justify';

export type TextComponentProps = Omit<RNTextProps, 'style'> & {
  variant?: TextVariant;
  color?: TextColor;
  align?: TextAlign;
  style?: TextStyle | TextStyle[];
};

/**
 * The only place a raw react-native <Text> may appear (enforced by the
 * local/no-raw-text lint rule) — every other component renders text through
 * this one, so font family, size, and color always come from tokens.
 */
export function Text({ variant = 'body', color = 'textPrimary', align, style, ...rest }: TextComponentProps) {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const variantStyle = typography[variant];

  return (
    <RNText
      {...rest}
      style={[
        {
          // Weight is already baked into the font family name itself
          // (fontFamily() resolves e.g. "Inter_700Bold" from
          // variantStyle.fontWeight) — do NOT also pass fontWeight here.
          // RN ignores fontWeight for custom fonts on iOS, but on
          // Android it doesn't: it synthesizes faux-bold on top of the
          // already-bold glyphs, widening advances past the measured
          // text width and clipping the trailing character. fontWeight
          // stays on the typography token type (fontFamily() needs it
          // to pick the family) — it just must never reach RNText's
          // style.
          fontFamily: fontFamily(locale, variantStyle.fontWeight),
          fontSize: variantStyle.fontSize,
          lineHeight: variantStyle.lineHeight,
          fontVariant: variantStyle.fontVariant,
          color: colors[color],
          textAlign: align,
          // Android-only (RN ignores this on iOS): removes Android's
          // extra vertical font padding, which also throws off tight
          // text-width measurement and contributed to the clipping.
          includeFontPadding: false,
        },
        style,
      ]}
    />
  );
}
