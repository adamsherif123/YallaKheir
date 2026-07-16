import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { FileText, HandCoins, Plus, ShieldCheck } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { formatCurrency, formatNumber, formatPercent, formatRelativeDays, type Locale } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { fetchFeaturedCase, fetchNonFeaturedCases } from '@/lib/queries/cases';
import { fetchNgoById } from '@/lib/queries/ngos';
import { useAsync } from '@/lib/queries/useAsync';
import { isZakatEligible, percentFunded, type Case, type Category } from '@/lib/types';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Not specified by the brief — a 16:9 hero/list-card image aspect ratio is a
// common card convention, chosen for this session and applied consistently
// to both the hero and list-card images. Flagged as invented in the report.
const IMAGE_ASPECT_RATIO = 16 / 9;

type HomeData = {
  featuredCase: Case | null;
  nonFeaturedCases: Case[];
  heroNgoName: string | null;
};

// Screen-specific composition of the entity-level query functions below —
// this is the "one place per entity, composed per screen" split described
// in the session report. Never touches supabase.from() directly.
async function fetchHomeData(locale: Locale): Promise<HomeData> {
  const [featuredCase, nonFeaturedCases] = await Promise.all([fetchFeaturedCase(), fetchNonFeaturedCases()]);
  // A case may have no administering NGO (Session 10B) — skip the lookup
  // entirely rather than querying for a null id, and leave heroNgoName
  // null so the "Verified by" line simply doesn't render.
  const ngo = featuredCase?.ngoId ? await fetchNgoById(featuredCase.ngoId) : null;
  const heroNgoName = ngo ? (locale === 'en' ? ngo.nameEn : ngo.name) : null;
  return { featuredCase, nonFeaturedCases, heroNgoName };
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();

  const [selectedCategory, setSelectedCategory] = useState<Category | 'all'>('all');
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const state = useAsync(() => fetchHomeData(locale), [locale, refreshKey]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
  }, []);

  // Refetch whenever Home regains focus — without this, a case the admin
  // just created wouldn't appear until a manual pull-to-refresh, since
  // useAsync only refires when its deps change and navigating back doesn't
  // change any of them.
  useFocusEffect(
    useCallback(() => {
      setRefreshKey((k) => k + 1);
    }, []),
  );

  // Derived at render time, not reset via an effect: once this refetch
  // resolves, state.status leaves 'loading' and the spinner disappears on
  // its own. `refreshing` itself is never explicitly set back to false —
  // it doesn't need to be, since it's only ever read through this
  // combination, and the next pull-to-refresh sets it (already-true) again
  // anyway.
  const showRefreshSpinner = refreshing && state.status === 'loading';

  const nonFeaturedCases = useMemo(
    () => (state.status === 'success' ? state.data.nonFeaturedCases : []),
    [state],
  );
  // Derived from the data (not hardcoded) so a category with no active case
  // never shows an empty filter chip.
  const categoriesInData = useMemo(
    () => Array.from(new Set(nonFeaturedCases.map((c) => c.category))),
    [nonFeaturedCases],
  );
  const filteredCases = useMemo(
    () =>
      selectedCategory === 'all' ? nonFeaturedCases : nonFeaturedCases.filter((c) => c.category === selectedCategory),
    [nonFeaturedCases, selectedCategory],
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
        <ErrorState onRetry={() => setRefreshKey((k) => k + 1)} />
      </View>
    );
  }

  const { featuredCase, heroNgoName } = state.data;
  const heroTitle = featuredCase ? (locale === 'en' ? featuredCase.titleEn : featuredCase.title) : '';
  const heroSummary = featuredCase ? (locale === 'en' ? featuredCase.summaryEn : featuredCase.summary) : '';

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
      refreshControl={<RefreshControl refreshing={showRefreshSpinner} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      {/* Admin-only entry point. A non-admin never sees this — and even if
          they reached the route anyway, RLS rejects their INSERT (the UI
          hiding is convenience, the policy is the security). */}
      {profile?.isAdmin ? (
        <Button
          variant="secondary"
          fullWidth
          icon={<Plus color={colors.textPrimary} size={18} />}
          onPress={() => router.push('/admin/create-case')}
        >
          {t('admin.createCase')}
        </Button>
      ) : null}

      {featuredCase ? (
        <Card shadow="raised" onPress={() => router.push(`/case/${featuredCase.id}`)} style={styles.bleedCard}>
          <View style={styles.heroImageWrap}>
            <Image
              source={{ uri: featuredCase.gallery[0] }}
              style={[styles.heroImage, { aspectRatio: IMAGE_ASPECT_RATIO, backgroundColor: colors.border }]}
              contentFit="cover"
              transition={300}
            />
            <View style={styles.overlayStart}>
              <Badge variant="neutral" label={t('home.thisMonthsCase')} />
            </View>
            {isZakatEligible(featuredCase) ? (
              <View style={styles.overlayEnd}>
                <Badge variant="zakat" label={t('common.zakatEligible')} />
              </View>
            ) : null}
          </View>

          <View style={styles.cardBody}>
            <Text variant="h1">{heroTitle}</Text>
            <Text variant="body" color="textSecondary">
              {heroSummary}
            </Text>

            <View style={styles.counterRow}>
              <AnimatedCounter target={featuredCase.raisedAmount} format="currency" />
              <Text variant="body" color="accentText" style={styles.shrinkText}>
                {t('home.ofGoal', { amount: formatCurrency(featuredCase.goalAmount, locale) })}
              </Text>
            </View>

            <ProgressBar value={percentFunded(featuredCase)} />

            <View style={styles.statsRow}>
              <Text variant="caption" color="textMuted" style={styles.shrinkText}>
                {t('home.donorsCount', { count: formatNumber(featuredCase.donorCount, locale) })}
              </Text>
              <Text variant="caption" color="textMuted" style={styles.shrinkText}>
                {formatRelativeDays(featuredCase.deadline, locale)}
              </Text>
            </View>

            <View style={styles.buttonStack}>
              <Button variant="primary" fullWidth onPress={() => router.push(`/donate/${featuredCase.id}`)}>
                {t('home.donateNow')}
              </Button>
              <Button variant="secondary" fullWidth onPress={() => router.push('/give-monthly')}>
                {t('home.giveMonthly')}
              </Button>
            </View>

            {heroNgoName ? (
              <Text variant="caption" color="textMuted">
                {t('home.verifiedBy', { name: heroNgoName })}
              </Text>
            ) : null}
          </View>
        </Card>
      ) : (
        <Card shadow="soft">
          <EmptyState title={t('home.noFeaturedCaseTitle')} body={t('home.noFeaturedCaseBody')} />
        </Card>
      )}

      <View style={styles.section}>
        <Text variant="h2">{t('home.whereYourMoneyGoes')}</Text>
        <WhereRow
          icon={<HandCoins color={colors.primary} size={24} />}
          title={t('home.goesToCase')}
          sub={t('home.goesToCaseSub')}
        />
        <WhereRow
          icon={<ShieldCheck color={colors.primary} size={24} />}
          title={t('home.verifiedNgos')}
          sub={t('home.verifiedNgosSub')}
        />
        <WhereRow
          icon={<FileText color={colors.primary} size={24} />}
          title={t('home.transparentReports')}
          sub={t('home.transparentReportsSub')}
        />
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('home.moreCases')}</Text>

        {nonFeaturedCases.length > 0 ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Chip label={t('home.all')} selected={selectedCategory === 'all'} onPress={() => setSelectedCategory('all')} />
              {categoriesInData.map((category) => (
                <Chip
                  key={category}
                  label={t(`categories.${category}`)}
                  selected={selectedCategory === category}
                  onPress={() => setSelectedCategory(category)}
                />
              ))}
            </ScrollView>

            <View style={styles.caseList}>
              {filteredCases.map((c) => (
                <CaseListCard key={c.id} caseItem={c} onPress={() => router.push(`/case/${c.id}`)} />
              ))}
            </View>
          </>
        ) : (
          <EmptyState title={t('home.noMoreCasesTitle')} body={t('home.noMoreCasesBody')} />
        )}
      </View>
    </ScrollView>
  );
}

function WhereRow({ icon, title, sub }: { icon: ReactNode; title: string; sub: string }) {
  return (
    <View style={styles.whereRow}>
      {icon}
      <View style={styles.whereTextWrap}>
        <Text variant="body">{title}</Text>
        <Text variant="caption" color="textMuted">
          {sub}
        </Text>
      </View>
    </View>
  );
}

function CaseListCard({ caseItem, onPress }: { caseItem: Case; onPress: () => void }) {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();

  const title = locale === 'en' ? caseItem.titleEn : caseItem.title;
  const location = locale === 'en' ? caseItem.locationEn : caseItem.location;
  const fraction = percentFunded(caseItem);

  return (
    <Card shadow="soft" onPress={onPress} style={styles.bleedCard}>
      <Image
        source={{ uri: caseItem.gallery[0] }}
        style={[styles.listImage, { aspectRatio: IMAGE_ASPECT_RATIO, backgroundColor: colors.border }]}
        contentFit="cover"
        transition={300}
      />
      <View style={styles.cardBody}>
        <View style={styles.badgeRow}>
          <Badge variant="category" category={caseItem.category} label={t(`categories.${caseItem.category}`)} />
          {isZakatEligible(caseItem) ? <Badge variant="zakat" label={t('common.zakatEligible')} /> : null}
        </View>
        <Text variant="h2">{title}</Text>
        <ProgressBar value={fraction} height={4} />
        <View style={styles.statsRow}>
          <Text variant="caption" color="textMuted" style={styles.shrinkText}>
            {t('home.percentFunded', { percent: formatPercent(fraction, locale) })}
          </Text>
          <Text variant="caption" color="textMuted" style={styles.shrinkText}>
            {formatCurrency(caseItem.raisedAmount, locale)}
          </Text>
        </View>
        <View style={styles.statsRow}>
          <Text variant="caption" color="textMuted" style={styles.shrinkText}>
            {location}
          </Text>
          <Text variant="caption" color="textMuted" style={styles.shrinkText}>
            {formatRelativeDays(caseItem.deadline, locale)}
          </Text>
        </View>
      </View>
    </Card>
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
  // Overrides Card's default padding to let the hero/list image bleed edge
  // to edge; non-image content is re-padded inside `cardBody` below.
  bleedCard: {
    padding: 0,
    overflow: 'hidden',
  },
  // `overflow: 'hidden'` here isn't just for clipping — a View whose style is
  // *only* `position: 'relative'` has no paint-relevant property, so Fabric's
  // view-flattening optimization can collapse it out of the native tree
  // entirely. Its `position: 'absolute'` children (the overlay badges) then
  // resolve against the next real ancestor up instead of this box — observed
  // as the badges rendering pinned to the screen's top-start corner instead
  // of the image's. Any paint-relevant style prevents the flattening; this
  // one also happens to give the correct edge-to-edge image clip for free.
  heroImageWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    borderTopStartRadius: radius.lg,
    borderTopEndRadius: radius.lg,
  },
  listImage: {
    width: '100%',
    borderTopStartRadius: radius.lg,
    borderTopEndRadius: radius.lg,
  },
  overlayStart: {
    position: 'absolute',
    top: spacing.sm,
    start: spacing.sm,
  },
  overlayEnd: {
    position: 'absolute',
    top: spacing.sm,
    end: spacing.sm,
  },
  cardBody: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // English strings run ~1.5-2x longer than Arabic — anything sitting next
  // to another flexible value in a row needs somewhere to give, or it
  // silently overflows past the row's visual edge instead of wrapping.
  shrinkText: {
    flexShrink: 1,
  },
  buttonStack: {
    gap: spacing.sm,
  },
  section: {
    gap: spacing.md,
  },
  whereRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  whereTextWrap: {
    flex: 1,
    gap: 2,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  caseList: {
    gap: spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
