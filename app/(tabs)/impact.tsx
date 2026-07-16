import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Card } from '@/components/Card';
import { DonationRow } from '@/components/DonationRow';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { GivingBreakdown } from '@/components/GivingBreakdown';
import { LoadingState } from '@/components/LoadingState';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { fetchCasesByIds } from '@/lib/queries/cases';
import { fetchMyDonations } from '@/lib/queries/donations';
import { useAsync } from '@/lib/queries/useAsync';
import { sumPiastres } from '@/lib/types';
import type { Case, Donation, GivingType, Piastres } from '@/lib/types';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

const THUMBNAIL_SIZE = 64;

// Fixed order, not sorted by amount — see GivingBreakdown.
const GIVING_TYPE_ORDER: GivingType[] = ['sadaqah', 'sadaqah_jariya', 'zakat'];

type ImpactData = {
  donations: Donation[];
  cases: Case[];
};

// Screen-specific composition — fetches this user's own donations (RLS
// auto-scopes to auth.uid(); fetchMyDonations still filters explicitly,
// see that file), then batch-resolves every case they've ever donated to
// (active or completed — Session 7's schema has no separate archived
// table, see lib/queries/cases.ts) in one query.
async function fetchImpactData(userId: string): Promise<ImpactData> {
  const myDonations = await fetchMyDonations(userId);
  const caseIds = myDonations.map((d) => d.caseId);
  const cases = await fetchCasesByIds(caseIds);
  return { donations: myDonations, cases };
}

function resolveCaseTitle(cases: Case[], caseId: string, locale: 'ar' | 'en'): string | null {
  const c = cases.find((x) => x.id === caseId);
  if (!c) return null;
  return locale === 'en' ? c.titleEn : c.title;
}

function computeGivingBreakdown(donations: Donation[]): { type: GivingType; amount: Piastres }[] {
  const succeeded = donations.filter((d) => d.status === 'succeeded');
  return GIVING_TYPE_ORDER.map((type) => ({
    type,
    amount: sumPiastres(succeeded.filter((d) => d.type === type).map((d) => d.amount)),
  }));
}

function computeReach(donations: Donation[], cases: Case[]): { caseCount: number; categoryCount: number } {
  const succeeded = donations.filter((d) => d.status === 'succeeded');
  const distinctCaseIds = Array.from(new Set(succeeded.map((d) => d.caseId)));
  const categoryCount = new Set(
    distinctCaseIds.map((id) => cases.find((c) => c.id === id)?.category).filter(Boolean),
  ).size;
  return { caseCount: distinctCaseIds.length, categoryCount };
}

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
// it.
function buildDeliveredImpact(donations: Donation[], cases: Case[], locale: 'ar' | 'en'): DeliveredImpactItem[] {
  const succeeded = donations.filter((d) => d.status === 'succeeded');
  const sorted = [...donations].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const items: DeliveredImpactItem[] = [];
  const seen = new Set<string>();
  for (const donation of sorted) {
    if (seen.has(donation.caseId)) continue;
    const c = cases.find((x) => x.id === donation.caseId);
    if (!c || !c.completed) continue;
    seen.add(donation.caseId);
    items.push({
      caseId: c.id,
      title: locale === 'en' ? c.titleEn : c.title,
      outcome: (locale === 'en' ? c.outcomeEn : c.outcome) ?? '',
      contribution: sumPiastres(succeeded.filter((d) => d.caseId === donation.caseId).map((d) => d.amount)),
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
  const { session } = useAuth();
  const userId = session?.user.id;

  const [refreshKey, setRefreshKey] = useState(0);
  const state = useAsync(
    () => (userId ? fetchImpactData(userId) : Promise.resolve<ImpactData>({ donations: [], cases: [] })),
    [userId, refreshKey],
  );

  // Refetch on focus. A donation is created as 'pending' and settled a few
  // seconds later by the Paymob webhook — coming back to this tab after
  // paying is exactly when the user expects to see it, and without this
  // the list would keep showing pre-payment data until a remount.
  useFocusEffect(
    useCallback(() => {
      setRefreshKey((k) => k + 1);
    }, []),
  );

  const sortedDonations = useMemo(
    () =>
      state.status === 'success'
        ? [...state.data.donations].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        : [],
    [state],
  );
  const resolvedCases = useMemo(() => (state.status === 'success' ? state.data.cases : []), [state]);

  const donationRows = useMemo(
    () =>
      sortedDonations.map((d) => ({
        donation: d,
        // Graceful fallback per the brief: a donation whose case can't be
        // resolved shows its receipt number rather than a blank or a crash.
        caseTitle: resolveCaseTitle(resolvedCases, d.caseId, locale) ?? `${t('impact.unknownCase')} — ${d.receiptNo}`,
      })),
    [sortedDonations, resolvedCases, locale, t],
  );

  const totalDonated = useMemo(
    () => sumPiastres(sortedDonations.filter((d) => d.status === 'succeeded').map((d) => d.amount)),
    [sortedDonations],
  );
  const givingBreakdown = useMemo(() => computeGivingBreakdown(sortedDonations), [sortedDonations]);
  const reach = useMemo(() => computeReach(sortedDonations, resolvedCases), [sortedDonations, resolvedCases]);
  const deliveredImpact = useMemo(
    () => buildDeliveredImpact(sortedDonations, resolvedCases, locale),
    [sortedDonations, resolvedCases, locale],
  );

  if (state.status === 'loading') {
    return (
      <View style={[styles.centerFill, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <LoadingState />
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={[styles.centerFill, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <ErrorState />
      </View>
    );
  }

  if (state.data.donations.length === 0) {
    return (
      <View style={[styles.centerFill, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
        <EmptyState title={t('impact.emptyTitle')} body={t('impact.emptyBody')} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
    >
      <Card shadow="raised" style={styles.summaryCard}>
        <Text variant="caption" color="textMuted">
          {t('impact.totalDonated')}
        </Text>
        <AnimatedCounter target={totalDonated} format="currency" color="primary" />
        <Text variant="caption" color="textMuted">
          {t('impact.donationCount', { count: formatNumber(sortedDonations.length, locale) })}
        </Text>
        <GivingBreakdown items={givingBreakdown} caseCount={reach.caseCount} categoryCount={reach.categoryCount} />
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
  centerFill: {
    flex: 1,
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
