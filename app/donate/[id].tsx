import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { ErrorState } from '@/components/ErrorState';
import { Input } from '@/components/Input';
import { LoadingState } from '@/components/LoadingState';
import { Text } from '@/components/Text';
import { formatCurrency, toPiastres } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { fetchCaseById } from '@/lib/queries/cases';
import { fetchDonationStatus } from '@/lib/queries/donations';
import { startCardPayment } from '@/lib/queries/payments';
import { useAsync } from '@/lib/queries/useAsync';
import { asPiastres, type Piastres } from '@/lib/types';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Same quick amounts the Case Detail bar offers, in EGP.
const QUICK_AMOUNTS_EGP = [50, 100, 250, 500];

// After the Paymob sheet closes we poll our OWN donation row (a read; the
// client never writes status) until the webhook settles it. ~1.5s × 13 ≈
// 19.5s, comfortably inside the brief's "poll for ~15-20s" window. The
// sheet result itself says nothing about the outcome — only the webhook
// knows — so this poll, not the sheet, is what decides which end state to
// show.
const POLL_INTERVAL_MS = 1500;
const POLL_ATTEMPTS = 13;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Returns 'succeeded'/'failed' the moment the webhook has written one, or
// 'pending' if it's still unsettled after the window (an honest "still
// confirming", never a fake success). A transient read error on one attempt
// is swallowed and retried — only a definitive settled status or the
// timeout ends the loop. `shouldContinue` lets the caller bail if the
// screen unmounts mid-poll.
type SettledOutcome = 'succeeded' | 'failed' | 'pending';
async function pollDonationOutcome(
  donationId: string,
  shouldContinue: () => boolean,
): Promise<SettledOutcome> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    if (!shouldContinue()) return 'pending';
    try {
      const status = await fetchDonationStatus(donationId);
      if (status === 'succeeded' || status === 'failed') return status;
    } catch {
      // Transient read error — keep polling; the webhook may still settle.
    }
    if (attempt < POLL_ATTEMPTS - 1) await delay(POLL_INTERVAL_MS);
  }
  return 'pending';
}

export default function DonateScreen() {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, amount: amountParam } = useLocalSearchParams<{ id: string; amount?: string }>();

  const caseState = useAsync(() => (id ? fetchCaseById(id) : Promise.resolve(null)), [id]);

  // Preselected from the Case Detail bar's chip, if the user picked one
  // there. Already piastres — it's passed as an integer, never re-parsed
  // through a float.
  const preselected = amountParam ? Number.parseInt(amountParam, 10) : 0;
  const [amount, setAmount] = useState<Piastres>(
    asPiastres(Number.isFinite(preselected) && preselected > 0 ? preselected : 0),
  );
  const [amountText, setAmountText] = useState(
    Number.isFinite(preselected) && preselected > 0 ? String(preselected / 100) : '',
  );

  const [starting, setStarting] = useState(false);
  // 'form' → paying UI; 'confirming' → polling after the sheet closed;
  // then one of the three settled end states. The client NEVER writes any
  // of these to the DB — 'phase' is local UI derived purely from READING
  // the donation row (see pollDonationOutcome).
  const [phase, setPhase] = useState<'form' | 'confirming' | SettledOutcome>('form');
  const [error, setError] = useState<string | null>(null);

  // Guards against setState-after-unmount if the user leaves mid-poll.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handlePay = async () => {
    if (!id) return;
    setError(null);
    if (amount <= 0) {
      setError(t('donate.errorAmount'));
      return;
    }

    setStarting(true);
    try {
      // The Edge Function creates the donation row as status='pending' and
      // hands back Paymob's hosted card page. The client never sees a
      // Paymob secret and never marks anything succeeded — see
      // lib/queries/payments.ts.
      const { iframeUrl, donationId } = await startCardPayment({
        amountPiastres: amount,
        caseId: id,
        donationType: 'sadaqah',
      });

      // openAuthSessionAsync (not openBrowserAsync): it resolves when the
      // user dismisses the sheet, which is the signal we need to move on.
      // Its result tells us nothing about whether the payment SUCCEEDED —
      // deliberately. Only the webhook knows that, so we POLL our own
      // donation row for the real outcome rather than assuming anything.
      await WebBrowser.openAuthSessionAsync(iframeUrl);
      if (!mountedRef.current) return;
      setPhase('confirming');
      const outcome = await pollDonationOutcome(donationId, () => mountedRef.current);
      if (!mountedRef.current) return;
      setPhase(outcome);
    } catch (err) {
      setError(t('donate.errorStart', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      if (mountedRef.current) setStarting(false);
    }
  };

  if (caseState.status === 'loading') {
    return <LoadingState />;
  }
  if (caseState.status === 'error') {
    return <ErrorState />;
  }
  if (!caseState.data) {
    return (
      <View style={[styles.centerFill, { backgroundColor: colors.bg }]}>
        <Stack.Screen options={{ title: t('donate.title') }} />
        <Text variant="body" color="danger" align="center">
          {t('donate.errorCaseMissing')}
        </Text>
      </View>
    );
  }

  const caseItem = caseState.data;
  const caseTitle = locale === 'en' ? caseItem.titleEn : caseItem.title;

  const amountLabel = formatCurrency(amount, locale);

  // While the webhook settles, poll and show an honest "confirming" state —
  // NOT a success. The donation is 'pending' in the DB right now.
  if (phase === 'confirming') {
    return (
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Stack.Screen options={{ title: t('donate.title') }} />
        <Card shadow="raised" style={styles.confirmingCard}>
          <ActivityIndicator color={colors.primary} />
          <Text variant="h2" align="center">
            {t('donate.confirmingTitle')}
          </Text>
          <Text variant="body" color="textSecondary" align="center">
            {t('donate.confirmingBody')}
          </Text>
        </Card>
      </ScrollView>
    );
  }

  // Verified SUCCESS. The case's raised_amount has been bumped by the
  // webhook; Home/Case Detail/Impact all refetch on focus, so it shows on
  // the next screen the user lands on.
  if (phase === 'succeeded') {
    return (
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Stack.Screen options={{ title: t('donate.title') }} />
        <Card shadow="raised" style={styles.card}>
          <Text variant="h2" color="success">
            {t('donate.successTitle')}
          </Text>
          <Text variant="body" color="textSecondary">
            {t('donate.successBody', { amount: amountLabel, case: caseTitle })}
          </Text>
        </Card>
        <Button variant="primary" fullWidth onPress={() => router.replace('/(tabs)/impact')}>
          {t('donate.viewImpact')}
        </Button>
        <Button variant="secondary" fullWidth onPress={() => router.back()}>
          {t('donate.backToApp')}
        </Button>
      </ScrollView>
    );
  }

  // Verified DECLINE. Say so plainly — never "submitted" — and offer a
  // retry that drops straight back to the form with the amount intact.
  if (phase === 'failed') {
    return (
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Stack.Screen options={{ title: t('donate.title') }} />
        <Card shadow="raised" style={styles.card}>
          <Text variant="h2" color="danger">
            {t('donate.declinedTitle')}
          </Text>
          <Text variant="body" color="textSecondary">
            {t('donate.declinedBody')}
          </Text>
        </Card>
        <Button variant="primary" fullWidth onPress={() => setPhase('form')}>
          {t('donate.tryAgain')}
        </Button>
        <Button variant="secondary" fullWidth onPress={() => router.back()}>
          {t('donate.backToApp')}
        </Button>
      </ScrollView>
    );
  }

  // Still 'pending' after the poll window. An honest "taking longer than
  // usual", NOT a claimed success — the webhook simply hasn't confirmed yet.
  if (phase === 'pending') {
    return (
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      >
        <Stack.Screen options={{ title: t('donate.title') }} />
        <Card shadow="raised" style={styles.card}>
          <Text variant="h2">{t('donate.pendingTitle')}</Text>
          <Text variant="body" color="textSecondary">
            {t('donate.pendingBody')}
          </Text>
        </Card>
        <Button variant="primary" fullWidth onPress={() => router.replace('/(tabs)/impact')}>
          {t('donate.viewImpact')}
        </Button>
        <Button variant="secondary" fullWidth onPress={() => router.back()}>
          {t('donate.backToApp')}
        </Button>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
    >
      <Stack.Screen options={{ title: t('donate.title') }} />

      <Text variant="h2">{caseTitle}</Text>

      <View style={styles.section}>
        <Text variant="caption" color="textSecondary">
          {t('donate.chooseAmount')}
        </Text>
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

        {/* variant="numeric" + onChangeValue is the money path — the raw
            text stays in amountText and onChangeValue hands back integer
            piastres via toPiastres. No float ever reaches the DB. */}
        <Input
          label={t('donate.amountLabel')}
          variant="numeric"
          value={amountText}
          onChangeText={setAmountText}
          onChangeValue={setAmount}
          placeholder="0.00"
        />
      </View>

      <Text variant="caption" color="textMuted">
        {t('donate.testModeNote')}
      </Text>

      {error ? (
        <Text variant="body" color="danger">
          {error}
        </Text>
      ) : null}

      <Button variant="primary" fullWidth loading={starting} disabled={amount <= 0} onPress={handlePay}>
        {t('donate.payButton')}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.lg,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  card: {
    gap: spacing.sm,
  },
  confirmingCard: {
    gap: spacing.sm,
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
