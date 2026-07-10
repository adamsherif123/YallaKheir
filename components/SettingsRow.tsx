import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { spacing } from '@/theme/tokens';

export type SettingsRowProps = {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  /** Arbitrary trailing control — a chevron icon, a Switch, or nothing. */
  trailing?: ReactNode;
  onPress?: () => void;
};

export function SettingsRow({ icon, title, subtitle, trailing, onPress }: SettingsRowProps) {
  const content = (
    <View style={styles.row}>
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
      <View style={styles.textSlot}>
        <Text variant="body">{title}</Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailingSlot}>{trailing}</View> : null}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textSlot: {
    flex: 1,
    gap: 2,
  },
  trailingSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
