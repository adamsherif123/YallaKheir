import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { FileText, HandCoins, ShieldCheck } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { formatCurrency, formatNumber, formatPercent, formatRelativeDays, type Locale } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { isZakatEligible, percentFunded, type Case, type Category } from '@/lib/types';
import { cases } from '@/mocks/cases';
import { ngos } from '@/mocks/ngos';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Not specified by the brief — a 16:9 hero/list-card image aspect ratio is a
// common card convention, chosen for this session and applied consistently
// to both the hero and list-card images. Flagged as invented in the report.
const IMAGE_ASPECT_RATIO = 16 / 9;
const REFRESH_STUB_MS = 800;

const featuredCase = cases.find((c) => c.featured)!;
const nonFeaturedCases = cases.filter((c) => !c.featured);
// Derived from the data (not hardcoded) so a category with no active case
// never shows an empty filter chip.
const CATEGORIES_IN_DATA = Array.from(new Set(nonFeaturedCases.map((c) => c.category)));

function resolveNgoName(ngoId: string, locale: Locale): string | null {
  const ngo = ngos.find((n) => n.id === ngoId);
  if (!ngo) return null;
  return locale === 'en' ? ngo.nameEn : ngo.name;
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<Category | 'all'>('all');

  // Stub — Session 3 has no backend to refresh from. Resolves after a fixed
  // delay purely to exercise the pull-to-refresh UI.
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), REFRESH_STUB_MS);
  }, []);

  const filteredCases = useMemo(
    () =>
      selectedCategory === 'all'
        ? nonFeaturedCases
        : nonFeaturedCases.filter((c) => c.category === selectedCategory),
    [selectedCategory],
  );

  const heroTitle = locale === 'en' ? featuredCase.titleEn : featuredCase.title;
  const heroSummary = locale === 'en' ? featuredCase.summaryEn : featuredCase.summary;
  const heroNgoName = resolveNgoName(featuredCase.ngoId, locale);

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Card shadow="raised" onPress={() => router.push(`/case/${featuredCase.id}`)} style={styles.bleedCard}>
        <View style={styles.heroImageWrap}>
          <Image
            source={{ uri: featuredCase.gallery[0] }}
            style={[
              styles.heroImage,
              { aspectRatio: IMAGE_ASPECT_RATIO, backgroundColor: colors.border },
            ]}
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
            <Button variant="primary" fullWidth onPress={() => console.log('TODO(Session 4): donate now')}>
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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Chip label={t('home.all')} selected={selectedCategory === 'all'} onPress={() => setSelectedCategory('all')} />
          {CATEGORIES_IN_DATA.map((category) => (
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
