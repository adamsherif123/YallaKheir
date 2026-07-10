import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge } from './Badge';
import { Text } from './Text';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import type { GivingType, Piastres } from '@/lib/types';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type DonationRowProps = {
  /** Already resolved (across active + archived cases) and localized by the caller. */
  caseTitle: string;
  givingType: GivingType;
  /** Already translated by the caller — this component doesn't own a locale namespace. */
  givingTypeLabel: string;
  amount: Piastres;
  /** ISO date string. */
  date: string;
  onPress?: () => void;
};

export function DonationRow({ caseTitle, givingType, givingTypeLabel, amount, date, onPress }: DonationRowProps) {
  const { colors } = useTheme();
  const { locale, isRTL } = useLocale();

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.row}>
      <View style={styles.info}>
        <Text variant="body" numberOfLines={1}>
          {caseTitle}
        </Text>
        <View style={styles.metaRow}>
          <Badge variant="givingType" givingType={givingType} label={givingTypeLabel} />
          <Text variant="caption" color="textMuted">
            {formatDate(date, locale)}
          </Text>
        </View>
      </View>
      <View style={styles.trailing}>
        <Text variant="body">{formatCurrency(amount, locale)}</Text>
        <ChevronRight color={colors.textMuted} size={18} style={isRTL ? styles.flip : undefined} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  info: {
    flex: 1,
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  flip: {
    transform: [{ scaleX: -1 }],
  },
});
