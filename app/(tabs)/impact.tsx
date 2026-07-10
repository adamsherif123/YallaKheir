import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Card } from '@/components/Card';
import { DonationRow } from '@/components/DonationRow';
import { Text } from '@/components/Text';
import { formatNumber } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { sumPiastres } from '@/lib/types';
import type { Case } from '@/lib/types';
import { archivedCases } from '@/mocks/archivedCases';
import { cases } from '@/mocks/cases';
import { donations } from '@/mocks/donations';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Donations can reference a case that has since been archived (e.g.
// donation-4 → case-water-well) — resolve titles across both arrays,
// never just the active one.
const ALL_CASES: Case[] = [...cases, ...archivedCases];

const IMAGE_ASPECT_RATIO = 16 / 9;

function resolveCaseTitle(caseId: string, locale: 'ar' | 'en'): string | null {
  const c = ALL_CASES.find((x) => x.id === caseId);
  if (!c) return null;
  return locale === 'en' ? c.titleEn : c.title;
}

const SORTED_DONATIONS = [...donations].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

const TOTAL_DONATED = sumPiastres(
  donations.filter((d) => d.status === 'succeeded').map((d) => d.amount),
);

export default function ImpactScreen() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const donationRows = useMemo(
    () =>
      SORTED_DONATIONS.map((d) => {
        const resolvedTitle = resolveCaseTitle(d.caseId, locale);
        return {
          donation: d,
          // Graceful fallback per the brief: a donation whose case is
          // missing from both arrays shows its receipt number rather
          // than a blank or a crash.
          caseTitle: resolvedTitle ?? `${t('impact.unknownCase')} — ${d.receiptNo}`,
        };
      }),
    [locale, t],
  );

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
    >
      <Card shadow="raised" style={styles.summaryCard}>
        <Text variant="caption" color="textMuted">
          {t('impact.totalDonated')}
        </Text>
        <AnimatedCounter target={TOTAL_DONATED} format="currency" color="primary" />
        <Text variant="caption" color="textMuted">
          {t('impact.donationCount', { count: formatNumber(donations.length, locale) })}
        </Text>
      </Card>

      <View style={styles.section}>
        <Text variant="h2">{t('impact.historyTitle')}</Text>
        <Card shadow="soft" style={styles.listCard}>
          {donationRows.map(({ donation, caseTitle }, index) => (
            <View
              key={donation.id}
              style={[styles.rowWrap, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
            >
              <DonationRow
                caseTitle={caseTitle}
                givingType={donation.type}
                givingTypeLabel={t(`givingTypes.${donation.type}`)}
                amount={donation.amount}
                date={donation.date}
                onPress={() => router.push(`/receipt/${donation.id}`)}
              />
            </View>
          ))}
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('impact.completedTitle')}</Text>
        <View style={styles.archiveList}>
          {archivedCases.map((c) => (
            <Card key={c.id} shadow="soft" style={styles.bleedCard}>
              <Image
                source={{ uri: c.gallery[0] }}
                style={[styles.archiveImage, { aspectRatio: IMAGE_ASPECT_RATIO, backgroundColor: colors.border }]}
                contentFit="cover"
                transition={300}
              />
              <View style={styles.archiveBody}>
                <Text variant="body">{locale === 'en' ? c.titleEn : c.title}</Text>
                <Text variant="h2" color="primary">
                  {locale === 'en' ? c.outcomeEn : c.outcome}
                </Text>
              </View>
            </Card>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.xl,
  },
  summaryCard: {
    gap: spacing.xs,
  },
  section: {
    gap: spacing.sm,
  },
  listCard: {
    padding: 0,
  },
  rowWrap: {
    paddingHorizontal: spacing.md,
  },
  archiveList: {
    gap: spacing.md,
  },
  bleedCard: {
    padding: 0,
    overflow: 'hidden',
  },
  archiveImage: {
    width: '100%',
    borderTopStartRadius: radius.lg,
    borderTopEndRadius: radius.lg,
  },
  archiveBody: {
    padding: spacing.md,
    gap: spacing.xs,
  },
});
