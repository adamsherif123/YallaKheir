import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Badge } from './Badge';
import { Text } from './Text';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import type { GivingType, Piastres } from '@/lib/types';
import { givingTypeColors, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type GivingBreakdownItem = {
  type: GivingType;
  amount: Piastres;
};

export type GivingBreakdownProps = {
  /** Fixed display order (sadaqah / sadaqah_jariya / zakat) — not sorted by
   * amount, so the bar and legend never reorder as amounts change. */
  items: GivingBreakdownItem[];
  caseCount: number;
  categoryCount: number;
};

// A segmented bar rather than a pie chart — reads at a glance and mirrors
// cleanly under RTL for free, since each segment is just a flex-proportional
// View in a row (no angle math to flip).
export function GivingBreakdown({ items, caseCount, categoryCount }: GivingBreakdownProps) {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();

  return (
    <View style={styles.wrap}>
      <View style={[styles.bar, { backgroundColor: colors.progressTrack }]}>
        {items.map((item) => (
          <View
            key={item.type}
            style={{
              flex: item.amount,
              backgroundColor: item.type === 'zakat' ? colors.accent : givingTypeColors[item.type],
            }}
          />
        ))}
      </View>

      <View style={styles.legend}>
        {items.map((item) => (
          <View key={item.type} style={styles.legendRow}>
            <Badge variant="givingType" givingType={item.type} label={t(`givingTypes.${item.type}`)} />
            <Text variant="body" style={styles.legendAmount}>
              {formatCurrency(item.amount, locale)}
            </Text>
          </View>
        ))}
      </View>

      <Text variant="caption" color="textMuted">
        {t('impact.reachSummary', {
          caseCount: formatNumber(caseCount, locale),
          categoryCount: formatNumber(categoryCount, locale),
        })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  bar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  legend: {
    gap: spacing.xs,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  legendAmount: {
    flexShrink: 1,
  },
});
