import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Matches Supabase's own documented default OTP request cooldown, so the
// UI never invites a resend tap that Supabase would just reject with
// over_sms_send_rate_limit anyway.
const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyOtpScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { verifyOtp, signInWithOtp } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async () => {
    if (!phone) return;
    setError(null);
    setVerifying(true);
    const { error: verifyError } = await verifyOtp(phone, code);
    setVerifying(false);

    if (verifyError) {
      setError(t(verifyError));
      return;
    }
    // No manual navigation needed — the root layout's Stack.Protected
    // reacts to the session change (via onAuthStateChange) and swaps to
    // the tabs on its own.
  };

  const handleResend = async () => {
    if (!phone || cooldown > 0) return;
    setError(null);
    setResending(true);
    const { error: resendError } = await signInWithOtp(phone);
    setResending(false);

    if (resendError) {
      setError(t(resendError));
      return;
    }
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}
    >
      <Stack.Screen options={{ headerShown: true, title: t('auth.otpTitle') }} />

      <Text variant="body" color="textSecondary">
        {t('auth.otpSubtitle', { phone })}
      </Text>

      <View style={styles.fields}>
        <Input
          label={t('auth.otpLabel')}
          variant="numeric"
          value={code}
          onChangeText={setCode}
          placeholder="123456"
          error={error ?? undefined}
        />
      </View>

      <Button variant="primary" fullWidth loading={verifying} disabled={!code} onPress={handleVerify}>
        {t('auth.verifyButton')}
      </Button>

      <View style={styles.linkRow}>
        <Button
          variant="ghost"
          size="sm"
          loading={resending}
          disabled={cooldown > 0}
          onPress={handleResend}
        >
          {cooldown > 0 ? t('auth.resendCodeIn', { seconds: cooldown }) : t('auth.resendCode')}
        </Button>
        <Button variant="ghost" size="sm" onPress={() => router.back()}>
          {t('auth.changeNumber')}
        </Button>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.lg,
  },
  fields: {
    gap: spacing.md,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
