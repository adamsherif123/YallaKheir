import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import type { Category } from '@/lib/types';
import { categoryColors, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type BadgeVariant = 'neutral' | 'category' | 'zakat' | 'status';
export type BadgeStatus = 'pending' | 'succeeded' | 'failed' | 'refunded';

export type BadgeProps = {
  label: string;
  variant?: BadgeVariant;
  /** Required when variant is 'category'. */
  category?: Category;
  /** Required when variant is 'status'. */
  status?: BadgeStatus;
  icon?: ReactNode;
};

// The old design gave the three donation types three inconsistent
// treatments (one pill, two bare text) — every Badge variant below shares
// this exact same pill structure; only the color pairing differs.
//
// Background is the semantic color at low opacity (derived at runtime from
// the token value, not a new hex constant) so we never need a full palette
// of "onX" background tokens — the text keeps the full-strength color.
export function Badge({ label, variant = 'neutral', category, status, icon }: BadgeProps) {
  const { colors } = useTheme();

  let backgroundColor: string = colors.bgSurface;
  let textColor: string = colors.textSecondary;

  if (variant === 'category' && category) {
    const base = categoryColors[category];
    backgroundColor = `${base}22`;
    textColor = base;
  } else if (variant === 'zakat') {
    backgroundColor = `${colors.accent}22`;
    // Never use `accent` itself as a text color (2.04:1 on light bg) —
    // accentText is the darkened, readable variant. See theme/tokens.ts.
    textColor = colors.accentText;
  } else if (variant === 'status' && status) {
    const statusColor =
      status === 'succeeded'
        ? colors.success
        : status === 'failed'
          ? colors.danger
          : status === 'refunded'
            ? colors.textMuted
            : colors.textSecondary; // pending
    backgroundColor = `${statusColor}22`;
    textColor = statusColor;
  }

  return (
    <View style={[styles.base, { backgroundColor }]}>
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
      <Text variant="caption" style={{ color: textColor }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
