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

// UI shell only — same constraints as sign-in.tsx: no OTP, no
// validation, no auth SDK, not gated behind anything yet.
export default function SignUpScreen() {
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
      <Stack.Screen options={{ headerShown: true, title: t('auth.signUpTitle') }} />

      <View style={styles.fields}>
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
        onPress={() => console.log('TODO(Session 9): sign up', phoneText, email)}
      >
        {t('auth.continueButton')}
      </Button>

      <View style={styles.linkRow}>
        <Text variant="body" color="textSecondary">
          {t('auth.haveAccountPrompt')}
        </Text>
        <Button variant="ghost" size="sm" onPress={() => router.push('/sign-in')}>
          {t('auth.signInLink')}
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
