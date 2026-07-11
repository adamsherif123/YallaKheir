import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Card } from '@/components/Card';
import { DonationRow } from '@/components/DonationRow';
import { GivingBreakdown } from '@/components/GivingBreakdown';
import { Text } from '@/components/Text';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { sumPiastres } from '@/lib/types';
import type { Case, GivingType, Piastres } from '@/lib/types';
import { archivedCases } from '@/mocks/archivedCases';
import { cases } from '@/mocks/cases';
import { donations } from '@/mocks/donations';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Donations can reference a case that has since been archived (e.g.
// donation-4 → case-water-well) — resolve titles across both arrays,
// never just the active one.
const ALL_CASES: Case[] = [...cases, ...archivedCases];

const THUMBNAIL_SIZE = 64;

function resolveCaseTitle(caseId: string, locale: 'ar' | 'en'): string | null {
  const c = ALL_CASES.find((x) => x.id === caseId);
  if (!c) return null;
  return locale === 'en' ? c.titleEn : c.title;
}

const SUCCEEDED_DONATIONS = donations.filter((d) => d.status === 'succeeded');

const SORTED_DONATIONS = [...donations].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

const TOTAL_DONATED = sumPiastres(SUCCEEDED_DONATIONS.map((d) => d.amount));

// Fixed order, not sorted by amount — see GivingBreakdown.
const GIVING_TYPE_ORDER: GivingType[] = ['sadaqah', 'sadaqah_jariya', 'zakat'];

const GIVING_BREAKDOWN = GIVING_TYPE_ORDER.map((type) => ({
  type,
  amount: sumPiastres(SUCCEEDED_DONATIONS.filter((d) => d.type === type).map((d) => d.amount)),
}));

const DISTINCT_CASE_IDS = Array.from(new Set(SUCCEEDED_DONATIONS.map((d) => d.caseId)));

const DISTINCT_CATEGORY_COUNT = new Set(
  DISTINCT_CASE_IDS.map((id) => ALL_CASES.find((c) => c.id === id)?.category).filter(Boolean),
).size;

type DeliveredImpactItem = {
  caseId: string;
  title: string;
  outcome: string;
  contribution: Piastres;
  thumbnail: string;
};

// Only cases the user actually donated to that have since completed — the
// org's full completed-case list belongs elsewhere, not on a personal
// Impact page. Dedupes by case and sums every donation this user made to
// it (mocks only ever have one each, but a real user could give twice).
function buildDeliveredImpact(locale: 'ar' | 'en'): DeliveredImpactItem[] {
  const items: DeliveredImpactItem[] = [];
  const seen = new Set<string>();
  for (const donation of SORTED_DONATIONS) {
    if (seen.has(donation.caseId)) continue;
    const c = ALL_CASES.find((x) => x.id === donation.caseId);
    if (!c || !c.completed) continue;
    seen.add(donation.caseId);
    items.push({
      caseId: c.id,
      title: locale === 'en' ? c.titleEn : c.title,
      outcome: (locale === 'en' ? c.outcomeEn : c.outcome) ?? '',
      contribution: sumPiastres(SUCCEEDED_DONATIONS.filter((d) => d.caseId === donation.caseId).map((d) => d.amount)),
      thumbnail: c.gallery[0],
    });
  }
  return items;
}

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

  const deliveredImpact = useMemo(() => buildDeliveredImpact(locale), [locale]);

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
        <GivingBreakdown
          items={GIVING_BREAKDOWN}
          caseCount={DISTINCT_CASE_IDS.length}
          categoryCount={DISTINCT_CATEGORY_COUNT}
        />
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
        <Text variant="h2">{t('impact.deliveredTitle')}</Text>
        {deliveredImpact.length === 0 ? (
          <Card shadow="soft" style={styles.emptyCard}>
            <Text variant="body" color="textSecondary">
              {t('impact.deliveredEmpty')}
            </Text>
          </Card>
        ) : (
          <View style={styles.deliveredList}>
            {deliveredImpact.map((item) => (
              <Card key={item.caseId} shadow="soft" style={styles.deliveredCard}>
                <Image
                  source={{ uri: item.thumbnail }}
                  style={[styles.thumbnail, { backgroundColor: colors.border }]}
                  contentFit="cover"
                  transition={300}
                />
                <View style={styles.deliveredTextWrap}>
                  <Text variant="caption" color="textMuted" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="body" numberOfLines={2}>
                    {item.outcome}
                  </Text>
                  <Text variant="caption" color="primary">
                    {t('impact.yourContribution', { amount: formatCurrency(item.contribution, locale) })}
                  </Text>
                </View>
              </Card>
            ))}
          </View>
        )}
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
  emptyCard: {
    gap: spacing.xs,
  },
  deliveredList: {
    gap: spacing.sm,
  },
  deliveredCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  thumbnail: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: radius.md,
    flexShrink: 0,
  },
  deliveredTextWrap: {
    flex: 1,
    gap: 2,
  },
});
