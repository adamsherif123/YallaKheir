import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, Stack, useRouter } from 'expo-router';
import { ImagePlus, Plus, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { ErrorState } from '@/components/ErrorState';
import { Input } from '@/components/Input';
import { LoadingState } from '@/components/LoadingState';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { formatCurrency } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { createCase, type CreateCaseBudgetItem } from '@/lib/queries/cases';
import { fetchAllNgos } from '@/lib/queries/ngos';
import { uploadCaseImage } from '@/lib/queries/storage';
import { useAsync } from '@/lib/queries/useAsync';
import { asPiastres, sumPiastres, type Category, type Piastres, type ZakatCategory } from '@/lib/types';
import { categoryColors, radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Derived from the token map rather than re-listing the enum by hand, so
// a new Category can never be added to lib/types.ts and silently go
// missing from this picker.
const CATEGORIES = Object.keys(categoryColors) as Category[];

const ZAKAT_CATEGORIES: ZakatCategory[] = [
  'faqir',
  'miskin',
  'gharim',
  'ibn_sabil',
  'riqab',
  'fi_sabilillah',
  'muallaf',
  'amil',
];

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// A budget row's amount is held as BOTH the raw text the admin typed and
// the parsed Piastres value — same split the zakat screen already uses,
// so the field can show exactly what was typed while the math only ever
// touches integer piastres.
type BudgetDraft = {
  key: string;
  label: string;
  labelEn: string;
  amountText: string;
  amount: Piastres;
};

function newBudgetDraft(): BudgetDraft {
  return {
    key: Math.random().toString(36).slice(2, 10),
    label: '',
    labelEn: '',
    amountText: '',
    amount: asPiastres(0),
  };
}

// A picked-but-not-yet-uploaded image. Uploads happen at submit, not at
// pick time, so abandoning the form doesn't litter the bucket with
// orphaned objects for a case that was never created.
const IMAGE_THUMB_SIZE = 88;

type PickedImage = {
  key: string;
  uri: string;
  mimeType?: string;
};

export default function CreateCaseScreen() {
  const { profile, loading: authLoading } = useAuth();

  // The screen's own is_admin gate. A non-admin who deep-links here is
  // redirected straight out — but this is UI hiding, NOT the security
  // boundary: RLS is (see the Session 10A migration). Waits for
  // authLoading so a not-yet-loaded profile isn't misread as "not admin".
  if (authLoading) {
    return <LoadingState />;
  }
  if (!profile?.isAdmin) {
    return <Redirect href="/(tabs)" />;
  }

  return <CreateCaseForm />;
}

function CreateCaseForm() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const ngosState = useAsync(() => fetchAllNgos(), []);

  const [title, setTitle] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [summary, setSummary] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [story, setStory] = useState('');
  const [storyEn, setStoryEn] = useState('');
  const [location, setLocation] = useState('');
  const [locationEn, setLocationEn] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [ngoId, setNgoId] = useState<string | null>(null);
  const [deadline, setDeadline] = useState('');
  const [images, setImages] = useState<PickedImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [featured, setFeatured] = useState(false);

  const [goalText, setGoalText] = useState('');
  const [goalAmount, setGoalAmount] = useState<Piastres>(asPiastres(0));

  const [budget, setBudget] = useState<BudgetDraft[]>([newBudgetDraft()]);

  const [zakatEligible, setZakatEligible] = useState(false);
  const [zakatCategory, setZakatCategory] = useState<ZakatCategory | null>(null);
  const [attestingNgoId, setAttestingNgoId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const budgetTotal = useMemo(() => sumPiastres(budget.map((b) => b.amount)), [budget]);
  // Integer piastres on both sides — an exact === is meaningful here in a
  // way it would never be with floats.
  const budgetMatchesGoal = goalAmount > 0 && budgetTotal === goalAmount;

  const updateBudget = (key: string, patch: Partial<BudgetDraft>) => {
    setBudget((prev) => prev.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  };

  const handlePickImages = async () => {
    setError(null);
    // Permission denial is a normal outcome, not an exception — tell the
    // admin what to do about it rather than silently doing nothing.
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t('admin.errorPermissionDenied'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (result.canceled) return;

    setImages((prev) => [
      ...prev,
      ...result.assets.map((asset) => ({
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        uri: asset.uri,
        mimeType: asset.mimeType,
      })),
    ]);
  };

  const handleSubmit = async () => {
    setError(null);

    // ngoId is deliberately absent from this check — an NGO is OPTIONAL as
    // of Session 10B. null means "no administering NGO", which is a valid
    // case, not an incomplete form.
    if (
      !title.trim() ||
      !titleEn.trim() ||
      !summary.trim() ||
      !summaryEn.trim() ||
      !story.trim() ||
      !storyEn.trim() ||
      !location.trim() ||
      !locationEn.trim() ||
      !category
    ) {
      setError(t('admin.errorRequired'));
      return;
    }
    if (goalAmount <= 0) {
      setError(t('admin.errorGoalPositive'));
      return;
    }
    if (!DATE_ONLY_PATTERN.test(deadline.trim())) {
      setError(t('admin.errorDeadline'));
      return;
    }
    const filledBudget = budget.filter((b) => b.label.trim() && b.labelEn.trim() && b.amount > 0);
    if (filledBudget.length === 0) {
      setError(t('admin.errorBudgetEmpty'));
      return;
    }
    // Mirrors the documented (but DB-unenforced) invariant from Session
    // 7's schema: budget items must sum exactly to goal_amount. Recomputed
    // from the FILLED rows here rather than trusting budgetTotal, which
    // also counts half-typed rows.
    if (sumPiastres(filledBudget.map((b) => b.amount)) !== goalAmount) {
      setError(t('admin.budgetMismatch'));
      return;
    }
    // Mirrors the REVISED cases_zakat_eligibility_consistent CHECK: an
    // eligible case still needs a category (and attestedAt, stamped
    // below), but the attesting NGO is now optional — the admin may
    // attest to eligibility himself.
    if (zakatEligible && !zakatCategory) {
      setError(t('admin.errorZakatIncomplete'));
      return;
    }

    const budgetItems: CreateCaseBudgetItem[] = filledBudget.map((b) => ({
      label: b.label.trim(),
      labelEn: b.labelEn.trim(),
      amount: b.amount,
    }));

    setSubmitting(true);
    try {
      // Upload FIRST, create the case only once every image has a real
      // public URL. If any upload fails this throws, and no case row is
      // ever written — better a case that doesn't exist than one whose
      // gallery points at images that aren't there.
      let gallery: string[] = [];
      if (images.length > 0) {
        setUploading(true);
        try {
          gallery = await Promise.all(images.map((img) => uploadCaseImage(img.uri, img.mimeType)));
        } catch (uploadErr) {
          const message = uploadErr instanceof Error ? uploadErr.message : String(uploadErr);
          setError(t('admin.errorUploadFailed', { message }));
          return;
        } finally {
          setUploading(false);
        }
      }

      await createCase({
        title: title.trim(),
        titleEn: titleEn.trim(),
        summary: summary.trim(),
        summaryEn: summaryEn.trim(),
        story: story.trim(),
        storyEn: storyEn.trim(),
        gallery,
        goalAmount,
        deadline: deadline.trim(),
        ngoId,
        category,
        location: location.trim(),
        locationEn: locationEn.trim(),
        featured,
        budget: budgetItems,
        zakatEligibility: zakatEligible && zakatCategory
          ? {
              eligible: true,
              category: zakatCategory,
              // null when the admin attests himself — allowed by the
              // revised CHECK.
              attestedByNgoId: attestingNgoId,
              attestedAt: new Date().toISOString(),
            }
          : { eligible: false },
      });
      router.back();
    } catch (err) {
      // Surface the DB's own message (e.g. a CHECK constraint violation)
      // rather than a generic string — the admin is technical enough for
      // it, and it's the difference between a fixable and a mystifying
      // failure.
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (ngosState.status === 'loading') {
    return <LoadingState />;
  }
  if (ngosState.status === 'error') {
    return <ErrorState />;
  }

  const ngos = ngosState.data;
  const switchTrackColor = { false: colors.border, true: colors.primary };

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
    >
      <Stack.Screen options={{ title: t('admin.createCaseTitle') }} />

      <View style={styles.section}>
        <Text variant="h2">{t('admin.sectionBasics')}</Text>
        <Input label={t('admin.titleAr')} value={title} onChangeText={setTitle} />
        <Input label={t('admin.titleEn')} value={titleEn} onChangeText={setTitleEn} />
        <Input label={t('admin.summaryAr')} value={summary} onChangeText={setSummary} multiline numberOfLines={2} />
        <Input label={t('admin.summaryEn')} value={summaryEn} onChangeText={setSummaryEn} multiline numberOfLines={2} />
        <Input label={t('admin.locationAr')} value={location} onChangeText={setLocation} />
        <Input label={t('admin.locationEn')} value={locationEn} onChangeText={setLocationEn} />
        <Input
          label={t('admin.deadline')}
          value={deadline}
          onChangeText={setDeadline}
          placeholder="2026-12-31"
        />

        <Text variant="caption" color="textSecondary">
          {t('admin.category')}
        </Text>
        <View style={styles.chipRow}>
          {CATEGORIES.map((c) => (
            <Chip
              key={c}
              label={t(`categories.${c}`)}
              selected={category === c}
              onPress={() => setCategory(c)}
            />
          ))}
        </View>

        {/* Optional as of Session 10B. The "No NGO" chip is the default
            selection, and is an explicit choice rather than just "nothing
            picked" — so the admin can also un-pick an NGO after picking
            one. If no NGOs exist at all, only this chip renders, and the
            form still submits fine. */}
        <Text variant="caption" color="textSecondary">
          {t('admin.ngo')}
        </Text>
        <View style={styles.chipRow}>
          <Chip label={t('admin.ngoNone')} selected={ngoId === null} onPress={() => setNgoId(null)} />
          {ngos.map((n) => (
            <Chip
              key={n.id}
              label={locale === 'en' ? n.nameEn : n.name}
              selected={ngoId === n.id}
              onPress={() => setNgoId(n.id)}
            />
          ))}
        </View>
        <Text variant="caption" color="textMuted">
          {t('admin.ngoHelp')}
        </Text>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('admin.sectionStory')}</Text>
        <Input label={t('admin.storyAr')} value={story} onChangeText={setStory} multiline numberOfLines={5} />
        <Input label={t('admin.storyEn')} value={storyEn} onChangeText={setStoryEn} multiline numberOfLines={5} />

        {/* Picked here, uploaded at submit (see handleSubmit) — so a
            form the admin abandons never leaves orphaned objects in the
            bucket. */}
        <Text variant="caption" color="textSecondary">
          {t('admin.gallery')}
        </Text>
        {images.length > 0 ? (
          <View style={styles.thumbRow}>
            {images.map((img) => (
              <View key={img.key} style={styles.thumbWrap}>
                <Image
                  source={{ uri: img.uri }}
                  style={[styles.thumb, { backgroundColor: colors.border }]}
                  contentFit="cover"
                />
                <Pressable
                  onPress={() => setImages((prev) => prev.filter((i) => i.key !== img.key))}
                  accessibilityRole="button"
                  accessibilityLabel={t('admin.removeImage')}
                  hitSlop={spacing.xs}
                  style={[styles.thumbRemove, { backgroundColor: colors.danger }]}
                >
                  <X color={colors.onDanger} size={12} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Button
          variant="secondary"
          icon={<ImagePlus color={colors.textPrimary} size={16} />}
          onPress={handlePickImages}
        >
          {t('admin.pickImages')}
        </Button>
        <Text variant="caption" color="textMuted">
          {uploading ? t('admin.uploadingImages') : t('admin.galleryHelp')}
        </Text>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('admin.sectionMoney')}</Text>
        {/* variant="numeric" + onChangeValue is the money path: the raw
            text stays in goalText, and onChangeValue hands back integer
            piastres via toPiastres — no float ever reaches the DB. */}
        <Input
          label={t('admin.goalAmount')}
          variant="numeric"
          value={goalText}
          onChangeText={setGoalText}
          onChangeValue={setGoalAmount}
          placeholder="0.00"
        />

        <Text variant="caption" color="textSecondary">
          {t('admin.budgetItems')}
        </Text>
        {budget.map((item) => (
          <Card key={item.key} shadow="soft" style={styles.budgetCard}>
            <Input
              label={t('admin.budgetLabelAr')}
              value={item.label}
              onChangeText={(text) => updateBudget(item.key, { label: text })}
            />
            <Input
              label={t('admin.budgetLabelEn')}
              value={item.labelEn}
              onChangeText={(text) => updateBudget(item.key, { labelEn: text })}
            />
            <Input
              label={t('admin.budgetAmount')}
              variant="numeric"
              value={item.amountText}
              onChangeText={(text) => updateBudget(item.key, { amountText: text })}
              onChangeValue={(amount) => updateBudget(item.key, { amount })}
              placeholder="0.00"
            />
            {budget.length > 1 ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<X color={colors.danger} size={16} />}
                onPress={() => setBudget((prev) => prev.filter((b) => b.key !== item.key))}
              >
                {t('admin.removeBudgetItem')}
              </Button>
            ) : null}
          </Card>
        ))}

        <Button
          variant="secondary"
          icon={<Plus color={colors.textPrimary} size={16} />}
          onPress={() => setBudget((prev) => [...prev, newBudgetDraft()])}
        >
          {t('admin.addBudgetItem')}
        </Button>

        {/* The running total vs goal, always visible — the admin can see
            the mismatch before they ever hit submit. */}
        <Card shadow="soft" style={styles.totalsCard}>
          <View style={styles.totalsRow}>
            <Text variant="caption" color="textMuted" style={styles.shrinkText}>
              {t('admin.budgetTotal', { total: formatCurrency(budgetTotal, locale) })}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.shrinkText}>
              {t('admin.budgetGoal', { goal: formatCurrency(goalAmount, locale) })}
            </Text>
          </View>
          <Text variant="caption" color={budgetMatchesGoal ? 'success' : 'danger'}>
            {budgetMatchesGoal ? t('admin.budgetMatches') : t('admin.budgetMismatch')}
          </Text>
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('admin.sectionZakat')}</Text>
        <Card shadow="soft" style={styles.toggleCard}>
          <View style={styles.totalsRow}>
            <Text variant="body" style={styles.shrinkText}>
              {t('admin.zakatEligible')}
            </Text>
            <Switch
              value={zakatEligible}
              onValueChange={setZakatEligible}
              trackColor={switchTrackColor}
              thumbColor={colors.bgElevated}
            />
          </View>

          {zakatEligible ? (
            <>
              <Text variant="caption" color="textMuted">
                {t('admin.zakatHelp')}
              </Text>

              <Text variant="caption" color="textSecondary">
                {t('admin.zakatCategory')}
              </Text>
              <View style={styles.chipRow}>
                {ZAKAT_CATEGORIES.map((zc) => (
                  <Chip
                    key={zc}
                    label={t(`zakatCategories.${zc}`)}
                    selected={zakatCategory === zc}
                    onPress={() => setZakatCategory(zc)}
                  />
                ))}
              </View>

              <Text variant="caption" color="textSecondary">
                {t('admin.zakatAttestingNgo')}
              </Text>
              <View style={styles.chipRow}>
                <Chip
                  label={t('admin.ngoNone')}
                  selected={attestingNgoId === null}
                  onPress={() => setAttestingNgoId(null)}
                />
                {ngos.map((n) => (
                  <Chip
                    key={n.id}
                    label={locale === 'en' ? n.nameEn : n.name}
                    selected={attestingNgoId === n.id}
                    onPress={() => setAttestingNgoId(n.id)}
                  />
                ))}
              </View>
            </>
          ) : null}
        </Card>
      </View>

      <View style={styles.section}>
        <Card shadow="soft" style={styles.toggleCard}>
          <View style={styles.totalsRow}>
            <Text variant="body" style={styles.shrinkText}>
              {t('admin.featured')}
            </Text>
            <Switch
              value={featured}
              onValueChange={setFeatured}
              trackColor={switchTrackColor}
              thumbColor={colors.bgElevated}
            />
          </View>
          {/* TODO(later): setting this does not unfeature the existing
              featured case — Home's fetchFeaturedCase uses maybeSingle(),
              so two featured rows would make it error. Flagged in the
              session report. */}
          <Text variant="caption" color="textMuted">
            {t('admin.featuredHelp')}
          </Text>
        </Card>
      </View>

      {error ? (
        <Text variant="body" color="danger">
          {error}
        </Text>
      ) : null}

      {/* No longer blocked by "zero NGOs exist" — an NGO is optional now.
          Still blocked while an upload is in flight, so submit can't fire
          twice mid-upload. */}
      <Button
        variant="primary"
        fullWidth
        loading={submitting}
        disabled={!budgetMatchesGoal || uploading}
        onPress={handleSubmit}
      >
        {t('admin.submit')}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  budgetCard: {
    gap: spacing.sm,
  },
  totalsCard: {
    gap: spacing.xs,
  },
  toggleCard: {
    gap: spacing.sm,
  },
  totalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  shrinkText: {
    flexShrink: 1,
  },
  thumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  thumbWrap: {
    position: 'relative',
  },
  thumb: {
    width: IMAGE_THUMB_SIZE,
    height: IMAGE_THUMB_SIZE,
    borderRadius: radius.md,
  },
  thumbRemove: {
    position: 'absolute',
    top: -spacing.xs,
    end: -spacing.xs,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
