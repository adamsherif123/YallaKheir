import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { cancelAnimation, Easing, useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';
// reanimated's own `runOnJS` re-export is deprecated in favor of
// `scheduleOnRN` directly from react-native-worklets (which reanimated
// itself depends on) — see the migration guide linked from that deprecation
// notice.
import { scheduleOnRN } from 'react-native-worklets';

import { Text, type TextColor } from './Text';
import { formatCurrency, formatNumber, type Locale } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { motion } from '@/theme/tokens';

// Hoisted: motion.easing.entrance never changes, so this curve is built once.
const ENTRANCE_EASING = Easing.bezier(...motion.easing.entrance);

export type AnimatedCounterProps = {
  /** Piastres when format is 'currency', a plain count when format is 'number'. */
  target: number;
  format?: 'currency' | 'number';
  color?: TextColor;
  duration?: number;
  /** Overrides the ambient app locale — for side-by-side ar/en comparisons. */
  locale?: Locale;
};

export function AnimatedCounter({
  target,
  format = 'number',
  color = 'textPrimary',
  duration = motion.slow,
  locale: localeOverride,
}: AnimatedCounterProps) {
  const { locale: ambientLocale } = useLocale();
  const locale = localeOverride ?? ambientLocale;
  const progress = useSharedValue(0);
  const [displayValue, setDisplayValue] = useState(0);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (isMounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    // Reduce-motion preference not resolved yet — wait rather than flash an
    // animation that might immediately need to be skipped.
    if (reduceMotion === null) return;

    // This effect IS the synchronization point between the async
    // reduce-motion preference and the displayed value; there's no
    // external-system callback to move the next line into. Respecting the
    // a11y setting means showing the final value with no intermediate
    // render, which requires exactly this synchronous set.
    if (reduceMotion) {
      cancelAnimation(progress);
      progress.value = target;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDisplayValue(target);
      return;
    }

    // Reassigning `.value` to a new withTiming(...) here — whether this is
    // the initial mount animation or the target changed mid-flight —
    // implicitly replaces any in-progress animation on this shared value
    // and continues from its current interpolated position. This is what
    // gives "cancel and settle on the new value, don't queue" for free.
    progress.value = withTiming(target, { duration, easing: ENTRANCE_EASING });
  }, [target, reduceMotion, duration, progress]);

  useAnimatedReaction(
    () => progress.value,
    (value) => {
      scheduleOnRN(setDisplayValue, value);
    },
  );

  const rounded = Math.round(displayValue);
  const text = format === 'currency' ? formatCurrency(rounded, locale) : formatNumber(rounded, locale);

  // The `numeral` variant sets fontVariant: ['tabular-nums'] (see
  // theme/tokens.ts). Without it, Arabic-Indic digits — which have unequal
  // glyph widths in most fonts — cause the whole string to visibly reflow
  // horizontally on every frame while counting. tabular-nums fixes every
  // digit to the same advance width, so only the digits change, not the
  // layout.
  return (
    <Text variant="numeral" color={color}>
      {text}
    </Text>
  );
}
