import { Info } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { asPiastres, calculateZakat, isZakatEligible, sumPiastres } from '@/lib/types';
import type { Case, NisabBasis, Piastres, ZakatCategory } from '@/lib/types';
import { cases } from '@/mocks/cases';
import { ngos } from '@/mocks/ngos';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Illustrative placeholder prices for this session only — there is no
// backend/price feed yet. calculateZakat takes prices as required
// arguments specifically so they can never be silently baked into the
// math; these constants are the ONLY place they're supplied from, and
// the on-screen price+date disclosure below always reflects them
// verbatim. MUST be replaced by a live daily gold/silver price feed
// before this ships to production — see the TODO below.
// TODO(backend): replace with a live daily gold/silver price feed.
const PLACEHOLDER_GOLD_PRICE_PER_GRAM = asPiastres(480_000); // EGP 4,800/g
const PLACEHOLDER_SILVER_PRICE_PER_GRAM = asPiastres(6_000); // EGP 60/g

// This calculation is never persisted this session (no backend) — the id
// only needs to be stable for the lifetime of one draft, not globally
// unique, so a fixed constant is enough rather than minting a fresh one
// on every keystroke-triggered recompute.
const DRAFT_CALCULATION_ID = 'zakat-calc-draft';

const ELIGIBLE_CASES = cases.filter(isZakatEligible);

function resolveNgoName(ngoId: string, locale: 'ar' | 'en'): string {
  const ngo = ngos.find((n) => n.id === ngoId);
  if (!ngo) return '';
  return locale === 'en' ? ngo.nameEn : ngo.name;
}

export default function ZakatScreen() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const [basis, setBasis] = useState<NisabBasis>('silver');

  // Gold/silver holdings are plain grams, not money — Input's numeric
  // variant's onChangeValue always converts through toPiastres (EGP),
  // which would silently treat "100" grams as "100 EGP". These two
  // fields deliberately use only value/onChangeText (for the numeric
  // keyboard + forced-LTR styling) and parse the raw float locally,
  // never onChangeValue.
  const [goldGramsText, setGoldGramsText] = useState('');
  const [silverGramsText, setSilverGramsText] = useState('');
  const goldGramsOwned = Number.parseFloat(goldGramsText) || 0;
  const silverGramsOwned = Number.parseFloat(silverGramsText) || 0;

  const [cashText, setCashText] = useState('');
  const [cash, setCash] = useState<Piastres>(asPiastres(0));
  const [investmentsText, setInvestmentsText] = useState('');
  const [investments, setInvestments] = useState<Piastres>(asPiastres(0));
  const [owedText, setOwedText] = useState('');
  const [moneyOwedToYou, setMoneyOwedToYou] = useState<Piastres>(asPiastres(0));
  const [debtsText, setDebtsText] = useState('');
  const [debtsYouOwe, setDebtsYouOwe] = useState<Piastres>(asPiastres(0));

  const [allocations, setAllocations] = useState<Record<string, Piastres>>({});
  const [allocationText, setAllocationText] = useState<Record<string, string>>({});

  // The only zakat math anywhere in this file is this one call — every
  // number below (netWealth, nisabThreshold, exceedsNisab, zakatDue)
  // comes straight from calculateZakat's return value.
  const result = useMemo(
    () =>
      calculateZakat(
        DRAFT_CALCULATION_ID,
        { goldGramsOwned, silverGramsOwned, cash, investments, moneyOwedToYou, debtsYouOwe },
        basis,
        PLACEHOLDER_GOLD_PRICE_PER_GRAM,
        PLACEHOLDER_SILVER_PRICE_PER_GRAM,
      ),
    [goldGramsOwned, silverGramsOwned, cash, investments, moneyOwedToYou, debtsYouOwe, basis],
  );

  // `allocations` holds exactly what the user typed, never clamped or
  // reset — the same clamp-on-read discipline ProgressBar already uses
  // for its 0..1 value. The EFFECTIVE (displayed/counted) allocation per
  // case is derived here at render time: walk the eligible cases in
  // order, and each case gets min(entered, remaining), where remaining
  // is zakatDue minus the running total of prior effective allocations.
  // If zakatDue later drops (e.g. the user reduces a wealth field), the
  // effective totals shrink automatically without erasing anything the
  // user typed; if zakatDue rises again, previously-clamped entries
  // recover on their own since nothing was destroyed.
  const effectiveAllocations = useMemo(() => {
    const effective: Record<string, Piastres> = {};
    let runningTotal = asPiastres(0);
    for (const c of ELIGIBLE_CASES) {
      const entered = allocations[c.id] ?? asPiastres(0);
      const remaining = asPiastres(Math.max(0, result.zakatDue - runningTotal));
      const clamped = asPiastres(Math.min(entered, remaining));
      effective[c.id] = clamped;
      runningTotal = asPiastres(runningTotal + clamped);
    }
    return effective;
  }, [allocations, result.zakatDue]);

  const totalAllocated = useMemo(
    () => sumPiastres(Object.values(effectiveAllocations)),
    [effectiveAllocations],
  );

  const handleAllocationChange = (caseId: string, amount: Piastres) => {
    setAllocations((prev) => ({ ...prev, [caseId]: amount }));
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
    >
      <Text variant="body" color="textSecondary">
        {t('zakat.intro')}
      </Text>

      <View style={styles.section}>
        <Text variant="h2">{t('zakat.basisTitle')}</Text>
        <View style={styles.chipRow}>
          <Chip label={t('zakat.basisSilver')} selected={basis === 'silver'} onPress={() => setBasis('silver')} />
          <Chip label={t('zakat.basisGold')} selected={basis === 'gold'} onPress={() => setBasis('gold')} />
        </View>
        <Text variant="caption" color="textMuted">
          {t('zakat.basisExplanation')}
        </Text>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('zakat.inputsTitle')}</Text>
        <Input
          label={t('zakat.goldGramsLabel')}
          variant="numeric"
          value={goldGramsText}
          onChangeText={setGoldGramsText}
          placeholder="0"
        />
        <Input
          label={t('zakat.silverGramsLabel')}
          variant="numeric"
          value={silverGramsText}
          onChangeText={setSilverGramsText}
          placeholder="0"
        />
        <Input
          label={t('zakat.cashLabel')}
          variant="numeric"
          value={cashText}
          onChangeText={setCashText}
          onChangeValue={setCash}
          placeholder="0.00"
        />
        <Input
          label={t('zakat.investmentsLabel')}
          variant="numeric"
          value={investmentsText}
          onChangeText={setInvestmentsText}
          onChangeValue={setInvestments}
          placeholder="0.00"
        />
        <Input
          label={t('zakat.owedLabel')}
          variant="numeric"
          value={owedText}
          onChangeText={setOwedText}
          onChangeValue={setMoneyOwedToYou}
          placeholder="0.00"
        />
        <Input
          label={t('zakat.debtsLabel')}
          variant="numeric"
          value={debtsText}
          onChangeText={setDebtsText}
          onChangeValue={setDebtsYouOwe}
          placeholder="0.00"
        />
      </View>

      <View style={styles.section}>
        <Text variant="caption" color="textMuted">
          {t('zakat.priceDisclosure', {
            gold: formatCurrency(PLACEHOLDER_GOLD_PRICE_PER_GRAM, locale),
            silver: formatCurrency(PLACEHOLDER_SILVER_PRICE_PER_GRAM, locale),
            date: formatDate(result.nisabAsOf, locale),
          })}
        </Text>
        <Text variant="caption" color="textMuted">
          {t('zakat.priceWarning')}
        </Text>
      </View>

      <Card shadow="raised" style={styles.resultCard}>
        <View style={styles.statsRow}>
          <Text variant="caption" color="textMuted" style={styles.shrinkText}>
            {t('zakat.netWealthLabel')}
          </Text>
          <Text variant="body" style={styles.shrinkText}>
            {formatCurrency(result.netWealth, locale)}
          </Text>
        </View>
        <View style={styles.statsRow}>
          <Text variant="caption" color="textMuted" style={styles.shrinkText}>
            {t('zakat.nisabLabel')}
          </Text>
          <Text variant="body" style={styles.shrinkText}>
            {formatCurrency(result.nisabThreshold, locale)}
          </Text>
        </View>

        {/* Deliberately the SAME neutral icon and color regardless of
            exceedsNisab — not owing zakat is not a failure, and owing it
            is not a success. See the session brief: no green checkmark
            for "no zakat due". */}
        <View style={styles.statusRow}>
          <Info color={colors.textSecondary} size={18} />
          <Text variant="body" color="textSecondary" style={styles.statusText}>
            {result.exceedsNisab ? t('zakat.aboveNisab') : t('zakat.belowNisab')}
          </Text>
        </View>

        <View style={styles.dueBlock}>
          <Text variant="caption" color="textMuted">
            {t('zakat.dueLabel')}
          </Text>
          <Text variant="display" color="primary">
            {formatCurrency(result.zakatDue, locale)}
          </Text>
        </View>

        <Text variant="caption" color="textMuted">
          {t('zakat.disclaimer')}
        </Text>
      </Card>

      {result.zakatDue > 0 ? (
        <View style={styles.section}>
          <Text variant="h2">{t('zakat.directTitle')}</Text>

          {ELIGIBLE_CASES.length === 0 ? (
            <Text variant="body" color="textMuted">
              {t('zakat.noEligibleCases')}
            </Text>
          ) : (
            <>
              <Text variant="caption" color="textMuted">
                {t('zakat.allocationProgress', {
                  allocated: formatCurrency(totalAllocated, locale),
                  total: formatCurrency(result.zakatDue, locale),
                })}
              </Text>
              <ProgressBar value={result.zakatDue > 0 ? totalAllocated / result.zakatDue : 0} />

              {ELIGIBLE_CASES.map((c) => (
                <EligibleCaseRow
                  key={c.id}
                  caseItem={c}
                  locale={locale}
                  allocationText={allocationText[c.id] ?? ''}
                  allocatedAmount={effectiveAllocations[c.id] ?? asPiastres(0)}
                  onChangeText={(text) => setAllocationText((prev) => ({ ...prev, [c.id]: text }))}
                  onChangeValue={(amount) => handleAllocationChange(c.id, amount)}
                />
              ))}

              <Button
                variant="primary"
                fullWidth
                disabled={totalAllocated === 0}
                onPress={() =>
                  console.log('TODO(Session 5): confirm zakat allocation', DRAFT_CALCULATION_ID, effectiveAllocations)
                }
              >
                {t('zakat.confirmAllocation')}
              </Button>
            </>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

function EligibleCaseRow({
  caseItem,
  locale,
  allocationText,
  allocatedAmount,
  onChangeText,
  onChangeValue,
}: {
  caseItem: Case & { zakatEligibility: { eligible: true; category: ZakatCategory; attestedByNgoId: string } };
  locale: 'ar' | 'en';
  allocationText: string;
  allocatedAmount: Piastres;
  onChangeText: (text: string) => void;
  onChangeValue: (amount: Piastres) => void;
}) {
  const { t } = useTranslation();
  const title = locale === 'en' ? caseItem.titleEn : caseItem.title;
  const ngoName = resolveNgoName(caseItem.zakatEligibility.attestedByNgoId, locale);

  return (
    <Card shadow="soft" style={styles.eligibleCard}>
      <Badge variant="zakat" label={t(`zakatCategories.${caseItem.zakatEligibility.category}`)} />
      <Text variant="body">{title}</Text>
      <Text variant="caption" color="textMuted">
        {t('zakat.attestedBy', { name: ngoName })}
      </Text>
      <Input
        label={t('zakat.allocateLabel')}
        variant="numeric"
        value={allocationText}
        onChangeText={onChangeText}
        onChangeValue={onChangeValue}
        placeholder="0.00"
        helperText={formatCurrency(allocatedAmount, locale)}
      />
    </Card>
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
    gap: spacing.sm,
  },
  resultCard: {
    gap: spacing.sm,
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
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusText: {
    flex: 1,
  },
  dueBlock: {
    gap: 2,
  },
  eligibleCard: {
    gap: spacing.xs,
  },
});
