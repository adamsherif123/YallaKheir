import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { formatCurrency, formatNumber, formatRelativeDays, toPiastres, type Locale } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { fetchCaseById } from '@/lib/queries/cases';
import { fetchNgoById } from '@/lib/queries/ngos';
import { useAsync } from '@/lib/queries/useAsync';
import { budgetTotal, isZakatEligible, percentFunded, type Case } from '@/lib/types';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Same invented ratio used for Home's hero/list images (see that file) —
// kept identical here for visual consistency across the two screens.
const IMAGE_ASPECT_RATIO = 16 / 9;
// Literal quick-donate amounts from the brief, in EGP.
const QUICK_AMOUNTS_EGP = [50, 100, 250, 500];

type NgoInfo = { name: string; verified: boolean };
type CaseDetailData = { caseItem: Case | null; ngo: NgoInfo | null };

async function fetchCaseDetailData(id: string, locale: Locale): Promise<CaseDetailData> {
  const caseItem = await fetchCaseById(id);
  if (!caseItem) return { caseItem: null, ngo: null };
  // A case may have no administering NGO (Session 10B) — skip the lookup
  // rather than querying for a null id. `ngo` stays null and the
  // "Verified by" row below simply doesn't render.
  const ngoRow = caseItem.ngoId ? await fetchNgoById(caseItem.ngoId) : null;
  const ngo: NgoInfo | null = ngoRow ? { name: locale === 'en' ? ngoRow.nameEn : ngoRow.name, verified: ngoRow.verified } : null;
  return { caseItem, ngo };
}

export default function CaseDetailScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { locale } = useLocale();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [refreshKey, setRefreshKey] = useState(0);
  const state = useAsync(
    () => (id ? fetchCaseDetailData(id, locale) : Promise.resolve<CaseDetailData>({ caseItem: null, ngo: null })),
    [id, locale, refreshKey],
  );

  // Refetch on focus — same pattern as Home/Impact. Returning here from the
  // donate flow after a successful donation must show the case's new
  // raised_amount + progress bar; useAsync only refires when its deps
  // change, and navigating back doesn't change id/locale on its own.
  useFocusEffect(
    useCallback(() => {
      setRefreshKey((k) => k + 1);
    }, []),
  );

  if (state.status === 'loading') {
    return (
      <View style={[styles.notFound, { backgroundColor: colors.bg, paddingTop: insets.top + spacing.lg }]}>
        <LoadingState />
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View style={[styles.notFound, { backgroundColor: colors.bg, paddingTop: insets.top + spacing.lg }]}>
        <ErrorState />
        <Button variant="secondary" onPress={() => router.back()}>
          {t('common.back')}
        </Button>
      </View>
    );
  }

  if (!state.data.caseItem) {
    return <NotFound />;
  }

  return <CaseDetail caseItem={state.data.caseItem} ngo={state.data.ngo} />;
}

function NotFound() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.notFound, { backgroundColor: colors.bg, paddingTop: insets.top + spacing.lg }]}>
      <Text variant="h2" align="center">
        {t('caseDetail.notFoundTitle')}
      </Text>
      <Text variant="body" color="textSecondary" align="center">
        {t('caseDetail.notFoundBody')}
      </Text>
      <Button variant="secondary" onPress={() => router.back()}>
        {t('common.back')}
      </Button>
    </View>
  );
}

function CaseDetail({ caseItem, ngo }: { caseItem: Case; ngo: NgoInfo | null }) {
  const { colors } = useTheme();
  const { locale, isRTL } = useLocale();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryWidth, setGalleryWidth] = useState(0);
  const [barHeight, setBarHeight] = useState(0);
  const [selectedAmount, setSelectedAmount] = useState<number | 'custom' | null>(null);

  const title = locale === 'en' ? caseItem.titleEn : caseItem.title;
  const story = locale === 'en' ? caseItem.storyEn : caseItem.story;
  const location = locale === 'en' ? caseItem.locationEn : caseItem.location;
  const outcome = locale === 'en' ? caseItem.outcomeEn : caseItem.outcome;
  const fraction = percentFunded(caseItem);
  const total = budgetTotal(caseItem);
  const showDonateUI = !caseItem.completed;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: showDonateUI ? barHeight : spacing.lg }}>
        <View style={styles.galleryWrap} onLayout={(e) => setGalleryWidth(e.nativeEvent.layout.width)}>
          {galleryWidth > 0 && caseItem.gallery.length > 1 ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const index = Math.round(e.nativeEvent.contentOffset.x / galleryWidth);
                setGalleryIndex(index);
              }}
            >
              {caseItem.gallery.map((uri) => (
                <Image
                  key={uri}
                  source={{ uri }}
                  style={{ width: galleryWidth, aspectRatio: IMAGE_ASPECT_RATIO, backgroundColor: colors.border }}
                  contentFit="cover"
                  transition={300}
                />
              ))}
            </ScrollView>
          ) : galleryWidth > 0 ? (
            <Image
              source={{ uri: caseItem.gallery[0] }}
              style={{ width: galleryWidth, aspectRatio: IMAGE_ASPECT_RATIO, backgroundColor: colors.border }}
              contentFit="cover"
              transition={300}
            />
          ) : null}

          {caseItem.gallery.length > 1 ? (
            <View style={styles.dotsRow}>
              {caseItem.gallery.map((uri, index) => (
                <View
                  key={uri}
                  style={[
                    styles.dot,
                    { backgroundColor: index === galleryIndex ? colors.bgElevated : `${colors.bgElevated}80` },
                  ]}
                />
              ))}
            </View>
          ) : null}

          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            style={[
              styles.backButton,
              { top: insets.top + spacing.sm, backgroundColor: `${colors.textPrimary}99` },
            ]}
          >
            <ArrowLeft color={colors.onPrimary} size={20} style={isRTL ? styles.flip : undefined} />
          </Pressable>
        </View>

        <View style={styles.body}>
          <View style={styles.badgeRow}>
            <Badge variant="category" category={caseItem.category} label={t(`categories.${caseItem.category}`)} />
            {isZakatEligible(caseItem) ? <Badge variant="zakat" label={t('common.zakatEligible')} /> : null}
          </View>

          <Text variant="h1">{title}</Text>

          <View style={styles.statsRow}>
            <Text variant="caption" color="textMuted" style={styles.shrinkText}>
              {location}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.shrinkText}>
              {formatRelativeDays(caseItem.deadline, locale)}
            </Text>
          </View>

          <AnimatedCounter target={caseItem.raisedAmount} format="currency" />
          <ProgressBar value={fraction} />
          <View style={styles.statsRow}>
            <Text variant="caption" color="textMuted" style={styles.shrinkText}>
              {t('home.ofGoal', { amount: formatCurrency(caseItem.goalAmount, locale) })}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.shrinkText}>
              {t('home.donorsCount', { count: formatNumber(caseItem.donorCount, locale) })}
            </Text>
          </View>

          {ngo ? (
            <View style={styles.verifiedRow}>
              {ngo.verified ? <ShieldCheck color={colors.success} size={14} /> : null}
              <Text variant="caption" color="textMuted" style={styles.shrinkText}>
                {t('home.verifiedBy', { name: ngo.name })}
              </Text>
            </View>
          ) : null}

          {caseItem.completed && outcome ? (
            <View style={[styles.outcomeCard, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}>
              <Text variant="h2" color="success">
                {t('caseDetail.outcomeTitle')}
              </Text>
              <Text variant="body">{outcome}</Text>
            </View>
          ) : null}

          <Text variant="h2">{t('caseDetail.story')}</Text>
          <Text variant="body">{story}</Text>

          <Text variant="h2">{t('caseDetail.budgetBreakdown')}</Text>
          <View style={styles.budgetList}>
            {caseItem.budget.map((item) => (
              <View key={item.id} style={styles.statsRow}>
                <Text variant="body" style={styles.shrinkText}>
                  {locale === 'en' ? item.labelEn : item.label}
                </Text>
                <Text variant="body" style={styles.shrinkText}>
                  {formatCurrency(item.amount, locale)}
                </Text>
              </View>
            ))}
            <View style={[styles.statsRow, styles.budgetTotalRow, { borderTopColor: colors.border }]}>
              <Text variant="h2" style={styles.shrinkText}>
                {t('caseDetail.total')}
              </Text>
              <Text variant="h2" style={styles.shrinkText}>
                {formatCurrency(total, locale)}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {showDonateUI ? (
        <View
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
          style={[
            styles.donateBar,
            {
              backgroundColor: colors.bgElevated,
              borderTopColor: colors.border,
              paddingBottom: insets.bottom + spacing.sm,
            },
          ]}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {QUICK_AMOUNTS_EGP.map((amount) => (
              <Chip
                key={amount}
                label={formatCurrency(toPiastres(amount), locale)}
                selected={selectedAmount === amount}
                onPress={() => setSelectedAmount(amount)}
              />
            ))}
            <Chip
              label={t('caseDetail.custom')}
              selected={selectedAmount === 'custom'}
              onPress={() => setSelectedAmount('custom')}
            />
          </ScrollView>
          {/* A picked chip pre-fills the donate screen's amount (passed as
              integer piastres, never a float); "Custom" or no selection
              just opens it empty for the user to type into. */}
          <Button
            variant="primary"
            fullWidth
            onPress={() =>
              router.push(
                typeof selectedAmount === 'number'
                  ? `/donate/${caseItem.id}?amount=${toPiastres(selectedAmount)}`
                  : `/donate/${caseItem.id}`,
              )
            }
          >
            {t('caseDetail.donate')}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  // overflow: 'hidden' is required, not decorative — a View styled with only
  // `position: 'relative'` has no paint-relevant property, so RN's view-
  // flattening optimization can drop it from the native tree, and its
  // `position: 'absolute'` children (back button, dots) then resolve against
  // the next real ancestor instead of this box. See the matching comment on
  // Home's heroImageWrap.
  galleryWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  dotsRow: {
    position: 'absolute',
    bottom: spacing.sm,
    start: 0,
    end: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  backButton: {
    position: 'absolute',
    start: spacing.sm,
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flip: {
    transform: [{ scaleX: -1 }],
  },
  body: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  badgeRow: {
    flexDirection: 'row',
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
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  outcomeCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  budgetList: {
    gap: spacing.sm,
  },
  budgetTotalRow: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
  },
  donateBar: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    borderTopWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
