import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { formatCurrency, formatNumber, formatPercent } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { getInitials } from '@/lib/text';
import { spacing, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

const SAMPLE_NAME = 'أحمد حسن';
const SAMPLE_FRACTION = 0.68;
const SAMPLE_PIASTRES = 25000;
const SAMPLE_NUMBER = 1234;

export default function RtlCheckScreen() {
  const { colors, isDark } = useTheme();
  const { locale, isRTL, setLocale } = useLocale();

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.content}
    >
      <View style={styles.toggleRow}>
        <Pressable
          onPress={() => setLocale('ar')}
          style={[
            styles.togglePill,
            { backgroundColor: locale === 'ar' ? colors.primary : colors.bgSurface, borderColor: colors.border },
          ]}
        >
          <Text color={locale === 'ar' ? 'onPrimary' : 'textPrimary'}>عربي</Text>
        </Pressable>
        <Pressable
          onPress={() => setLocale('en')}
          style={[
            styles.togglePill,
            { backgroundColor: locale === 'en' ? colors.primary : colors.bgSurface, borderColor: colors.border },
          ]}
        >
          <Text color={locale === 'en' ? 'onPrimary' : 'textPrimary'}>English</Text>
        </Pressable>
      </View>

      <Text variant="caption" color="textSecondary">
        locale: {locale} · isRTL: {String(isRTL)} · theme: {isDark ? 'dark' : 'light'}
      </Text>

      <View style={[styles.row, { borderColor: colors.border }]}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text color="onPrimary" style={styles.avatarText}>
            {getInitials(SAMPLE_NAME, locale)}
          </Text>
        </View>
        <Text color="textPrimary">{SAMPLE_NAME}</Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}>
        <Text variant="h2" color="textPrimary">
          {formatCurrency(SAMPLE_PIASTRES, locale)}
        </Text>
        <Text color="textSecondary">
          {formatNumber(SAMPLE_NUMBER, locale)} · {formatPercent(SAMPLE_FRACTION, locale)}
        </Text>
      </View>

      <View style={[styles.progressTrack, { backgroundColor: colors.progressTrack }]}>
        <View
          style={[
            styles.progressFill,
            { backgroundColor: colors.progressFill, width: `${SAMPLE_FRACTION * 100}%` },
          ]}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  togglePill: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: '700',
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
});
