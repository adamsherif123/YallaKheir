import { Stack } from 'expo-router';
import { Coins, Pause, Play, X } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { FieldRow } from '@/components/FieldRow';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { formatCurrency, formatNumber, toPiastres } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { asPiastres } from '@/lib/types';
import type { Piastres, Subscription, SubscriptionTarget } from '@/lib/types';
import { cases } from '@/mocks/cases';
import { subscription as existingSubscription } from '@/mocks/subscription';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Literal quick-amount presets from the brief, in EGP.
const QUICK_AMOUNTS_EGP = [100, 250, 500, 1000];
// The Subscription type caps chargeDay at 1–28 so it exists in every
// month including February — the picker only ever offers those values.
const CHARGE_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

const SPECIFIC_TARGET_CASES = cases.filter((c) => !c.featured);

function resolveCaseTitle(caseId: string, locale: 'ar' | 'en'): string {
  const c = cases.find((x) => x.id === caseId);
  if (!c) return caseId;
  return locale === 'en' ? c.titleEn : c.title;
}

type PendingAction = 'edit' | 'pause' | 'cancel' | null;

export default function GiveMonthlyScreen() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  // Session 4 has no backend — this local state stands in for a real
  // subscription record. Seeded from /mocks/subscription (an active
  // plan); Cancel below sets it to null locally to demonstrate the
  // "create" state without needing a second mock fixture.
  const [plan, setPlan] = useState<Subscription | null>(existingSubscription);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  // --- Create-flow draft state ---
  const [amountText, setAmountText] = useState('');
  const [amount, setAmount] = useState<Piastres>(asPiastres(0));
  const [chargeDay, setChargeDay] = useState(1);
  const [target, setTarget] = useState<SubscriptionTarget>({ kind: 'featured' });

  // --- Manage-flow edit-amount draft state ---
  const [editAmountText, setEditAmountText] = useState('');
  const [editAmount, setEditAmount] = useState<Piastres>(asPiastres(0));

  const handleStart = () => {
    const newPlan: Subscription = {
      id: 'sub-draft',
      target,
      amount,
      chargeDay,
      status: 'active',
      startedAt: new Date().toISOString(),
      totalGiven: asPiastres(0),
    };
    console.log('TODO(Session 5): create subscription', newPlan);
    setPlan(newPlan);
  };

  const handlePauseConfirm = () => {
    console.log('TODO(Session 5): pause subscription', plan?.id);
    setPlan((p) => (p ? { ...p, status: 'paused' } : p));
    setPendingAction(null);
  };

  const handleResume = () => {
    console.log('TODO(Session 5): resume subscription', plan?.id);
    setPlan((p) => (p ? { ...p, status: 'active' } : p));
  };

  const handleCancelConfirm = () => {
    console.log('TODO(Session 5): cancel subscription', plan?.id);
    setPlan(null);
    setPendingAction(null);
  };

  const handleSaveAmount = () => {
    console.log('TODO(Session 5): update subscription amount', plan?.id, editAmount);
    setPlan((p) => (p ? { ...p, amount: editAmount } : p));
    setPendingAction(null);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('giveMonthly.title') }} />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        {plan === null ? (
          <View style={styles.section}>
            <Text variant="body" color="textSecondary">
              {t('giveMonthly.createIntro')}
            </Text>

            <Text variant="h2">{t('giveMonthly.amountLabel')}</Text>
            <Input
              label={t('giveMonthly.amountLabel')}
              variant="numeric"
              value={amountText}
              onChangeText={setAmountText}
              onChangeValue={setAmount}
              placeholder="0.00"
            />
            <View style={styles.chipRow}>
              {QUICK_AMOUNTS_EGP.map((egp) => {
                const piastres = toPiastres(egp);
                return (
                  <Chip
                    key={egp}
                    label={formatCurrency(piastres, locale)}
                    selected={amount === piastres}
                    onPress={() => {
                      setAmount(asPiastres(piastres));
                      setAmountText(String(egp));
                    }}
                  />
                );
              })}
            </View>

            <Text variant="h2">{t('giveMonthly.chargeDayTitle')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {CHARGE_DAYS.map((day) => (
                <Chip
                  key={day}
                  label={formatNumber(day, locale)}
                  selected={chargeDay === day}
                  onPress={() => setChargeDay(day)}
                />
              ))}
            </ScrollView>

            <Text variant="h2">{t('giveMonthly.targetTitle')}</Text>
            <View style={styles.chipRow}>
              <Chip
                label={t('giveMonthly.targetFeatured')}
                selected={target.kind === 'featured'}
                onPress={() => setTarget({ kind: 'featured' })}
              />
              {SPECIFIC_TARGET_CASES.map((c) => (
                <Chip
                  key={c.id}
                  label={locale === 'en' ? c.titleEn : c.title}
                  selected={target.kind === 'case' && target.caseId === c.id}
                  onPress={() => setTarget({ kind: 'case', caseId: c.id })}
                />
              ))}
            </View>

            <Card shadow="soft" style={styles.impactCard}>
              <Text variant="caption" color="textMuted">
                {t('giveMonthly.impactTitle')}
              </Text>
              <Text variant="h1" color="primary">
                {formatCurrency(asPiastres(amount * 12), locale)}
              </Text>
            </Card>

            <Button variant="primary" fullWidth disabled={amount === 0} onPress={handleStart}>
              {t('giveMonthly.start')}
            </Button>
          </View>
        ) : (
          <View style={styles.section}>
            <Card shadow="raised" style={styles.planCard}>
              <View style={styles.badgeWrap}>
                <Badge
                  variant="neutral"
                  label={plan.status === 'active' ? t('giveMonthly.statusActive') : t('giveMonthly.statusPaused')}
                />
              </View>
              <FieldRow label={t('giveMonthly.amount')} value={formatCurrency(plan.amount, locale)} />
              <FieldRow label={t('giveMonthly.chargeDay')} value={formatNumber(plan.chargeDay, locale)} />
              <FieldRow
                label={t('giveMonthly.target')}
                value={
                  plan.target.kind === 'featured'
                    ? t('giveMonthly.targetFeatured')
                    : resolveCaseTitle(plan.target.caseId, locale)
                }
              />
              <FieldRow label={t('giveMonthly.totalGiven')} value={formatCurrency(plan.totalGiven, locale)} />
            </Card>

            {pendingAction === 'edit' ? (
              <Card shadow="soft" style={styles.actionCard}>
                <Input
                  label={t('giveMonthly.amountLabel')}
                  variant="numeric"
                  value={editAmountText}
                  onChangeText={setEditAmountText}
                  onChangeValue={setEditAmount}
                  placeholder="0.00"
                />
                <View style={styles.buttonRow}>
                  <Button variant="secondary" onPress={() => setPendingAction(null)}>
                    {t('giveMonthly.confirmBack')}
                  </Button>
                  <Button variant="primary" disabled={editAmount === 0} onPress={handleSaveAmount}>
                    {t('giveMonthly.save')}
                  </Button>
                </View>
              </Card>
            ) : (
              <Button
                variant="secondary"
                fullWidth
                icon={<Coins color={colors.textPrimary} size={18} />}
                onPress={() => {
                  setEditAmountText('');
                  setEditAmount(plan.amount);
                  setPendingAction('edit');
                }}
              >
                {t('giveMonthly.editAmount')}
              </Button>
            )}

            {plan.status === 'active' ? (
              <Button
                variant="secondary"
                fullWidth
                icon={<Pause color={colors.textPrimary} size={18} />}
                onPress={() => setPendingAction('pause')}
              >
                {t('giveMonthly.pause')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                fullWidth
                icon={<Play color={colors.textPrimary} size={18} />}
                onPress={handleResume}
              >
                {t('giveMonthly.resume')}
              </Button>
            )}
            {pendingAction === 'pause' ? (
              <Card shadow="soft" style={styles.actionCard}>
                <Text variant="body" color="textSecondary">
                  {t('giveMonthly.confirmPauseBody')}
                </Text>
                <View style={styles.buttonRow}>
                  <Button variant="secondary" onPress={() => setPendingAction(null)}>
                    {t('giveMonthly.confirmBack')}
                  </Button>
                  <Button variant="primary" onPress={handlePauseConfirm}>
                    {t('giveMonthly.pause')}
                  </Button>
                </View>
              </Card>
            ) : null}

            <Button
              variant="danger"
              fullWidth
              icon={<X color={colors.onDanger} size={18} />}
              onPress={() => setPendingAction('cancel')}
            >
              {t('giveMonthly.cancel')}
            </Button>
            {pendingAction === 'cancel' ? (
              <Card shadow="soft" style={styles.actionCard}>
                <Text variant="h2">{t('giveMonthly.confirmCancelTitle')}</Text>
                <Text variant="body" color="textSecondary">
                  {t('giveMonthly.confirmCancelBody')}
                </Text>
                <View style={styles.buttonRow}>
                  <Button variant="secondary" onPress={() => setPendingAction(null)}>
                    {t('giveMonthly.confirmBack')}
                  </Button>
                  <Button variant="danger" onPress={handleCancelConfirm}>
                    {t('giveMonthly.confirmYes')}
                  </Button>
                </View>
              </Card>
            ) : null}
          </View>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.xl,
  },
  section: {
    gap: spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  impactCard: {
    gap: spacing.xs,
  },
  planCard: {
    gap: spacing.sm,
    // Deliberately no alignItems override — default 'stretch' applies
    // uniformly to every child, including FieldRow's rows (which need
    // full card width for space-between to have anything to distribute).
    // The one child that must NOT stretch (the status Badge) opts out
    // individually via badgeWrap below, matching how Receipt already
    // isolates its badges in their own row rather than fighting the
    // card's own alignItems. A per-card alignItems override with
    // per-child exceptions the other way around (stretch overriding a
    // flex-start default) reproduced an Android-only text-measurement
    // bug on the rows below — see FieldRow.tsx.
  },
  badgeWrap: {
    alignSelf: 'flex-start',
  },
  actionCard: {
    gap: spacing.sm,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
