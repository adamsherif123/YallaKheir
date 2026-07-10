import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// UI shell only — no OTP, no validation, no auth SDK. Real phone-OTP
// auth is a later session. The tabs remain directly reachable; nothing
// is gated behind this screen yet.
export default function SignInScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [phoneText, setPhoneText] = useState('');
  const [email, setEmail] = useState('');

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}
    >
      <Stack.Screen options={{ headerShown: true, title: t('auth.signInTitle') }} />

      <View style={styles.fields}>
        {/* Egypt is phone-first — the phone field leads. Numeric variant
            without onChangeValue: same deliberate pattern as zakat's
            gram inputs, gets the LTR + numeric-keyboard treatment
            without money conversion, which doesn't apply to a phone
            number. */}
        <Input
          label={t('auth.phoneLabel')}
          variant="numeric"
          value={phoneText}
          onChangeText={setPhoneText}
          placeholder="+20 1xx xxx xxxx"
        />
        <Input label={t('auth.emailLabel')} value={email} onChangeText={setEmail} placeholder="you@example.com" />
      </View>

      <Button
        variant="primary"
        fullWidth
        onPress={() => console.log('TODO(Session 9): sign in', phoneText, email)}
      >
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
