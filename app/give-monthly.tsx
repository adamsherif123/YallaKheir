import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Coins, Pause, Play, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { ErrorState } from '@/components/ErrorState';
import { FieldRow } from '@/components/FieldRow';
import { Input } from '@/components/Input';
import { LoadingState } from '@/components/LoadingState';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { formatCurrency, formatNumber, toPiastres, type Locale } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { fetchFeaturedCase, fetchNonFeaturedCases } from '@/lib/queries/cases';
import { startCardPayment } from '@/lib/queries/payments';
import {
  cancelSubscription,
  createSubscription,
  fetchMySubscription,
  pauseSubscription,
  resumeSubscription,
  updateSubscriptionAmount,
} from '@/lib/queries/subscriptions';
import { useAsync } from '@/lib/queries/useAsync';
import { asPiastres } from '@/lib/types';
import type { Case, Piastres, Subscription, SubscriptionTarget } from '@/lib/types';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Literal quick-amount presets from the brief, in EGP.
const QUICK_AMOUNTS_EGP = [100, 250, 500, 1000];
// The Subscription type caps chargeDay at 1–28 so it exists in every
// month including February — the picker only ever offers those values.
const CHARGE_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

type PendingAction = 'edit' | 'pause' | 'cancel' | null;

type GiveMonthlyData = {
  subscription: Subscription | null;
  featuredCase: Case | null;
  targetCases: Case[];
};

async function fetchGiveMonthlyData(userId: string): Promise<GiveMonthlyData> {
  const [subscription, featuredCase, targetCases] = await Promise.all([
    fetchMySubscription(userId),
    fetchFeaturedCase(),
    fetchNonFeaturedCases(),
  ]);
  return { subscription, featuredCase, targetCases };
}

export default function GiveMonthlyScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const userId = session?.user.id;

  const [refreshKey, setRefreshKey] = useState(0);
  const state = useAsync(
    () =>
      userId
        ? fetchGiveMonthlyData(userId)
        : Promise.resolve<GiveMonthlyData>({ subscription: null, featuredCase: null, targetCases: [] }),
    [userId, refreshKey],
  );
  const refetch = useCallback(() => setRefreshKey((k) => k + 1), []);

  if (state.status === 'loading') {
    return <LoadingState />;
  }
  if (state.status === 'error') {
    return <ErrorState onRetry={refetch} />;
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('giveMonthly.title') }} />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        {state.data.subscription === null ? (
          <CreatePlan
            userId={userId}
            featuredCase={state.data.featuredCase}
            targetCases={state.data.targetCases}
            onCreated={refetch}
          />
        ) : (
          <ManagePlan
            plan={state.data.subscription}
            featuredCase={state.data.featuredCase}
            targetCases={state.data.targetCases}
            onChanged={refetch}
          />
        )}
      </ScrollView>
    </>
  );
}

function CreatePlan({
  userId,
  featuredCase,
  targetCases,
  onCreated,
}: {
  userId: string | undefined;
  featuredCase: Case | null;
  targetCases: Case[];
  onCreated: () => void;
}) {
  const { locale } = useLocale();
  const { t } = useTranslation();

  const [amountText, setAmountText] = useState('');
  const [amount, setAmount] = useState<Piastres>(asPiastres(0));
  const [chargeDay, setChargeDay] = useState(1);
  const [target, setTarget] = useState<SubscriptionTarget>({ kind: 'featured' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A monthly plan's target resolves to a real case for the FIRST charge:
  // 'featured' means "whichever case is featured right now". Without a
  // featured case there's nothing to charge against, so a featured-target
  // plan can't be started until the admin features one.
  const firstChargeCaseId =
    target.kind === 'case' ? target.caseId : (featuredCase?.id ?? null);

  const handleStart = async () => {
    if (!userId) return;
    setError(null);
    if (amount <= 0) return;
    if (!firstChargeCaseId) {
      setError(t('donate.errorCaseMissing'));
      return;
    }

    setSubmitting(true);
    let subscription: Subscription;
    try {
      // The plan row exists BEFORE any money moves. If the user abandons
      // the card page, the plan simply sits with no payment_method_id and
      // the Session-8 cron skips it ('skipped_no_payment_method') rather
      // than failing — no charge, no half-state.
      subscription = await createSubscription({ userId, target, amount, chargeDay });
    } catch (err) {
      setError(t('giveMonthly.errorSave', { message: err instanceof Error ? err.message : String(err) }));
      setSubmitting(false);
      return;
    }

    try {
      // The first charge, which is ALSO what saves the card token: it goes
      // through Paymob with saveCard, and the webhook attaches the
      // resulting card to this subscription so the recurring cron has
      // something to charge from month two onward.
      const { iframeUrl } = await startCardPayment({
        amountPiastres: amount,
        caseId: firstChargeCaseId,
        donationType: 'sadaqah_jariya',
        subscriptionId: subscription.id,
      });
      await WebBrowser.openAuthSessionAsync(iframeUrl);
    } catch (err) {
      setError(t('giveMonthly.errorStart', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      setSubmitting(false);
      // Refetch either way: the plan row exists now regardless of how the
      // card page went, so the UI should switch to the manage view.
      onCreated();
    }
  };

  return (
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
        {targetCases.map((c) => (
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

      <Text variant="caption" color="textMuted">
        {t('giveMonthly.firstChargeNote')}
      </Text>

      {error ? (
        <Text variant="body" color="danger">
          {error}
        </Text>
      ) : null}

      <Button variant="primary" fullWidth loading={submitting} disabled={amount === 0} onPress={handleStart}>
        {t('giveMonthly.start')}
      </Button>
    </View>
  );
}

function resolveTargetLabel(
  target: SubscriptionTarget,
  targetCases: Case[],
  featuredCase: Case | null,
  locale: Locale,
  featuredLabel: string,
): string {
  if (target.kind === 'featured') return featuredLabel;
  const all = featuredCase ? [featuredCase, ...targetCases] : targetCases;
  const c = all.find((x) => x.id === target.caseId);
  if (!c) return target.caseId;
  return locale === 'en' ? c.titleEn : c.title;
}

function ManagePlan({
  plan,
  featuredCase,
  targetCases,
  onChanged,
}: {
  plan: Subscription;
  featuredCase: Case | null;
  targetCases: Case[];
  onChanged: () => void;
}) {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [editAmountText, setEditAmountText] = useState('');
  const [editAmount, setEditAmount] = useState<Piastres>(asPiastres(0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Every action here is a plain UPDATE on a row the user owns — Session
  // 7's subscriptions_update_own RLS is what actually enforces that.
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
      setPendingAction(null);
      onChanged();
    } catch (err) {
      setError(t('giveMonthly.errorSave', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBusy(false);
    }
  };

  return (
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
          value={resolveTargetLabel(
            plan.target,
            targetCases,
            featuredCase,
            locale,
            t('giveMonthly.targetFeatured'),
          )}
        />
        <FieldRow label={t('giveMonthly.totalGiven')} value={formatCurrency(plan.totalGiven, locale)} />
      </Card>

      {error ? (
        <Text variant="body" color="danger">
          {error}
        </Text>
      ) : null}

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
            <Button
              variant="primary"
              loading={busy}
              disabled={editAmount === 0}
              onPress={() => run(() => updateSubscriptionAmount(plan.id, editAmount))}
            >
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
          loading={busy}
          icon={<Play color={colors.textPrimary} size={18} />}
          onPress={() => run(() => resumeSubscription(plan.id))}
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
            <Button variant="primary" loading={busy} onPress={() => run(() => pauseSubscription(plan.id))}>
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
            <Button variant="danger" loading={busy} onPress={() => run(() => cancelSubscription(plan.id))}>
              {t('giveMonthly.confirmYes')}
            </Button>
          </View>
        </Card>
      ) : null}
    </View>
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
