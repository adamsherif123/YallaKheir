import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { formatCurrency, formatDate, type Locale } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import type { Case, Donation } from '@/lib/types';
import { archivedCases } from '@/mocks/archivedCases';
import { cases } from '@/mocks/cases';
import { donations } from '@/mocks/donations';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Donations can reference an archived case — same resolution rule as
// the Impact screen, duplicated locally rather than shared, matching
// this codebase's existing per-screen-helper convention (see
// app/case/[id].tsx's own local resolveNgo).
const ALL_CASES: Case[] = [...cases, ...archivedCases];

function findDonation(id: string | undefined): Donation | undefined {
  return donations.find((d) => d.id === id);
}

function resolveCaseTitle(caseId: string, locale: Locale, fallback: string): string {
  const c = ALL_CASES.find((x) => x.id === caseId);
  if (!c) return fallback;
  return locale === 'en' ? c.titleEn : c.title;
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const donation = findDonation(id);

  if (!donation) {
    return <NotFound />;
  }

  return <Receipt donation={donation} />;
}

function NotFound() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('receipt.title') }} />
      <View style={[styles.notFound, { backgroundColor: colors.bg, paddingTop: insets.top + spacing.lg }]}>
        <Text variant="h2" align="center">
          {t('receipt.notFoundTitle')}
        </Text>
        <Text variant="body" color="textSecondary" align="center">
          {t('receipt.notFoundBody')}
        </Text>
        <Button variant="secondary" onPress={() => router.back()}>
          {t('common.back')}
        </Button>
      </View>
    </>
  );
}

function Receipt({ donation }: { donation: Donation }) {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const caseTitle = resolveCaseTitle(donation.caseId, locale, `${t('impact.unknownCase')} — ${donation.receiptNo}`);

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('receipt.title') }} />
      <View
        style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}
      >
        <View style={styles.content}>
          <Card shadow="raised" style={styles.card}>
            <View style={styles.headerRow}>
              <Badge variant="givingType" givingType={donation.type} label={t(`givingTypes.${donation.type}`)} />
              <Badge variant="status" status={donation.status} label={t(`receipt.statusValues.${donation.status}`)} />
            </View>

            <Text variant="display" color="primary">
              {formatCurrency(donation.amount, locale)}
            </Text>

            <View style={styles.fieldList}>
              <Field label={t('receipt.caseLabel')} value={caseTitle} />
              <Field label={t('receipt.receiptNo')} value={donation.receiptNo} />
              <Field label={t('receipt.dateLabel')} value={formatDate(donation.date, locale)} />
              <Field label={t('receipt.methodLabel')} value={donation.method} />
            </View>

            {donation.type === 'zakat' ? (
              <Text variant="caption" color="textMuted">
                {t('receipt.zakatNote', { id: donation.zakatCalculationId })}
              </Text>
            ) : null}
            {donation.type === 'sadaqah_jariya' ? (
              <Text variant="caption" color="textMuted">
                {t('receipt.recurringNote', { id: donation.subscriptionId })}
              </Text>
            ) : null}
          </Card>

          <Button
            variant="secondary"
            fullWidth
            onPress={() => console.log('TODO(Session 6): download/share receipt', donation.id)}
          >
            {t('receipt.download')}
          </Button>
        </View>
      </View>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fieldRow}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text variant="body">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  card: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  fieldList: {
    gap: spacing.sm,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
