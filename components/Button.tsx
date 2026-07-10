import { useCallback, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text, type TextColor, type TextVariant } from './Text';
import { motion, radius, spacing, type ColorScheme } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = {
  children: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
};

const SIZE_STYLES: Record<ButtonSize, { minHeight: number; paddingHorizontal: number; textVariant: TextVariant }> = {
  sm: { minHeight: 44, paddingHorizontal: spacing.md, textVariant: 'caption' },
  md: { minHeight: 48, paddingHorizontal: spacing.lg, textVariant: 'body' },
  lg: { minHeight: 56, paddingHorizontal: spacing.xl, textVariant: 'body' },
};

function getVariantStyle(
  variant: ButtonVariant,
  colors: ColorScheme,
): { backgroundColor: string; borderColor?: string; textColor: TextColor } {
  switch (variant) {
    case 'primary':
      return { backgroundColor: colors.primary, textColor: 'onPrimary' };
    case 'secondary':
      return { backgroundColor: colors.bgSurface, borderColor: colors.border, textColor: 'textPrimary' };
    case 'ghost':
      return { backgroundColor: 'transparent', textColor: 'primary' };
    case 'danger':
      return { backgroundColor: colors.danger, textColor: 'onDanger' };
  }
}

// Hoisted to module scope: motion.easing.entrance never changes, so this
// curve is built once instead of on every render/press.
const PRESS_EASING = Easing.bezier(...motion.easing.entrance);

export function Button({
  children,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  icon,
}: ButtonProps) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  // Reanimated's SharedValue.value assignment (below) is its documented,
  // sanctioned mutation API — a UI-thread mutable box outside React's
  // render cycle, not a React state mutation. This compiler-era
  // react-hooks/immutability rule doesn't know the difference, hence the
  // scoped disables on the two assignment lines.
  const handlePressIn = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability
    scale.value = withTiming(motion.pressScale, { duration: motion.fast, easing: PRESS_EASING });
  }, [scale]);

  const handlePressOut = useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability
    scale.value = withTiming(1, { duration: motion.fast, easing: PRESS_EASING });
  }, [scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const variantStyle = getVariantStyle(variant, colors);
  const sizeStyle = SIZE_STYLES[size];

  return (
    // The scale animation deliberately lives on an INNER Animated.View, not
    // on this Pressable directly. On Android, wrapping a Pressable that
    // hug-sizes to its text content with Animated.createAnimatedComponent
    // produced a reproducible bug where small (caption-variant) button
    // labels had their last 1-2 characters clipped — the animated native
    // view's content measurement didn't reliably match its actual text
    // content. Keeping this Pressable plain (like the unaffected Badge
    // component, which is a plain View) restores correct hug-content sizing;
    // the inner Animated.View only carries the transform and doesn't need to
    // do its own content measurement beyond what its already-correctly-sized
    // parent gives it.
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      onPressIn={isDisabled ? undefined : handlePressIn}
      onPressOut={isDisabled ? undefined : handlePressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        {
          minHeight: sizeStyle.minHeight,
          paddingHorizontal: sizeStyle.paddingHorizontal,
          backgroundColor: variantStyle.backgroundColor,
          borderColor: variantStyle.borderColor,
          borderWidth: variantStyle.borderColor ? 1 : 0,
          opacity: isDisabled ? 0.5 : 1,
        },
        fullWidth && styles.fullWidth,
      ]}
    >
      <Animated.View style={[styles.innerRow, animatedStyle]}>
        {loading ? (
          <ActivityIndicator color={colors[variantStyle.textColor]} />
        ) : (
          <>
            {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
            <Text variant={sizeStyle.textVariant} color={variantStyle.textColor}>
              {children}
            </Text>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  fullWidth: {
    width: '100%',
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
