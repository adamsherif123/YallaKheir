import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { radius, shadows, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type CardShadow = 'soft' | 'raised';

export type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  shadow?: CardShadow;
  style?: ViewStyle;
};

export function Card({ children, onPress, shadow = 'soft', style }: CardProps) {
  const { colors, isDark } = useTheme();
  const shadowStyle = shadows[isDark ? 'dark' : 'light'][shadow];

  const content = (
    <View
      style={[styles.base, { backgroundColor: colors.bgElevated, borderColor: colors.border }, shadowStyle, style]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
});
