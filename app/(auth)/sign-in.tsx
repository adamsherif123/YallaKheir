import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { normalizePhoneNumber } from '@/lib/phone';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export default function SignInScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signInWithOtp } = useAuth();

  const [phoneText, setPhoneText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleContinue = async () => {
    setError(null);
    const normalized = normalizePhoneNumber(phoneText);
    if (!normalized.valid) {
      setError(t('auth.errorInvalidPhone'));
      return;
    }

    setSubmitting(true);
    const { error: sendError } = await signInWithOtp(normalized.e164);
    setSubmitting(false);

    if (sendError) {
      setError(t(sendError));
      return;
    }
    router.push({ pathname: '/verify-otp', params: { phone: normalized.e164 } });
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}
    >
      <Stack.Screen options={{ headerShown: true, title: t('auth.signInTitle') }} />

      <View style={styles.fields}>
        {/* Phone variant, not numeric: numeric's decimal-pad has no "+",
            which a phone number needs (e.g. "+20..."). Gets the same LTR
            treatment as numeric, without money conversion, which doesn't
            apply to a phone number either way. */}
        <Input
          label={t('auth.phoneLabel')}
          variant="phone"
          value={phoneText}
          onChangeText={setPhoneText}
          placeholder="+20 1xx xxx xxxx"
          error={error ?? undefined}
        />
      </View>

      <Button variant="primary" fullWidth loading={submitting} disabled={!phoneText} onPress={handleContinue}>
        {t('auth.continueButton')}
      </Button>

      <View style={styles.linkRow}>
        <Text variant="body" color="textSecondary">
          {t('auth.noAccountPrompt')}
        </Text>
        <Button variant="ghost" size="sm" onPress={() => router.push('/sign-up')}>
          {t('auth.signUpLink')}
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
    gap: spacing.xs,
  },
});
