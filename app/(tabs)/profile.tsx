import { CreditCard, LogOut, Plus, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { SettingsRow } from '@/components/SettingsRow';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/AuthProvider';
import { formatDate } from '@/lib/format';
import { useLocale } from '@/lib/i18n';
import { updateDisplayName } from '@/lib/queries/profile';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Literal example labels from the brief — brand/masked-instrument names
// stay as-is regardless of locale, the same convention already used for
// donation.method. Still mock this session — payment methods aren't in
// this session's list of screens to convert (Session 10, alongside real
// payment wiring).
const PAYMENT_METHODS = [
  { id: 'visa', label: 'Visa •••• 4242', icon: CreditCard },
  { id: 'vodafone-cash', label: 'Vodafone Cash', icon: Smartphone },
] as const;

export default function ProfileScreen() {
  const { colors, isDark, toggle } = useTheme();
  const { locale, setLocale } = useLocale();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { profile, signOut, refreshProfile } = useAuth();

  const [notifNewCase, setNotifNewCase] = useState(true);
  const [notifReceipts, setNotifReceipts] = useState(true);
  const [notifZakatReminders, setNotifZakatReminders] = useState(true);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  const switchTrackColor = { false: colors.border, true: colors.primary };

  const handleSaveName = async () => {
    if (!profile || !nameInput.trim()) return;
    setSavingName(true);
    try {
      await updateDisplayName(profile.id, nameInput.trim());
      await refreshProfile();
    } finally {
      setSavingName(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}
    >
      <View style={styles.header}>
        <Avatar name={profile?.displayName ?? profile?.phone ?? ''} size="lg" />
        <Text variant="h1">{profile?.displayName ?? profile?.phone ?? ''}</Text>
        {profile?.createdAt ? (
          <Text variant="caption" color="textMuted">
            {t('profile.memberSince', { date: formatDate(profile.createdAt, locale) })}
          </Text>
        ) : null}

        {/* New user whose profiles row was auto-created by the Session-7
            auth trigger with display_name still null — handled gracefully
            (phone shown above as the fallback identity) rather than a
            blank name, plus this minimal inline way to set one. */}
        {profile && !profile.displayName ? (
          <View style={styles.nameEntryRow}>
            <Input label={t('profile.nameLabel')} value={nameInput} onChangeText={setNameInput} placeholder={t('profile.namePlaceholder')} />
            <Button variant="secondary" size="sm" loading={savingName} disabled={!nameInput.trim()} onPress={handleSaveName}>
              {t('profile.saveName')}
            </Button>
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('profile.languageTitle')}</Text>
        <View style={styles.chipRow}>
          <Chip label={t('profile.languageArabicName')} selected={locale === 'ar'} onPress={() => setLocale('ar')} />
          <Chip label={t('profile.languageEnglishName')} selected={locale === 'en'} onPress={() => setLocale('en')} />
        </View>
        <Text variant="caption" color="textMuted">
          {t('profile.languageRestartNote')}
        </Text>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('profile.appearanceTitle')}</Text>
        <Card shadow="soft" style={styles.groupCard}>
          <SettingsRow
            title={t('profile.darkMode')}
            trailing={
              <Switch
                value={isDark}
                onValueChange={() => toggle()}
                trackColor={switchTrackColor}
                thumbColor={colors.bgElevated}
              />
            }
          />
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('profile.paymentMethodsTitle')}</Text>
        <Card shadow="soft" style={styles.groupCard}>
          {PAYMENT_METHODS.map((method, index) => (
            <View key={method.id} style={index > 0 ? [styles.divider, { borderTopColor: colors.border }] : undefined}>
              <SettingsRow title={method.label} icon={<method.icon color={colors.textPrimary} size={20} />} />
            </View>
          ))}
          <View style={[styles.divider, { borderTopColor: colors.border }]}>
            <SettingsRow
              title={t('profile.addPaymentMethod')}
              icon={<Plus color={colors.textPrimary} size={20} />}
              onPress={() => console.log('TODO(Session 10): add payment method')}
            />
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="h2">{t('profile.notificationsTitle')}</Text>
        <Card shadow="soft" style={styles.groupCard}>
          <SettingsRow
            title={t('profile.notifNewCase')}
            trailing={
              <Switch
                value={notifNewCase}
                onValueChange={setNotifNewCase}
                trackColor={switchTrackColor}
                thumbColor={colors.bgElevated}
              />
            }
          />
          <View style={[styles.divider, { borderTopColor: colors.border }]}>
            <SettingsRow
              title={t('profile.notifReceipts')}
              trailing={
                <Switch
                  value={notifReceipts}
                  onValueChange={setNotifReceipts}
                  trackColor={switchTrackColor}
                  thumbColor={colors.bgElevated}
                />
              }
            />
          </View>
          <View style={[styles.divider, { borderTopColor: colors.border }]}>
            <SettingsRow
              title={t('profile.notifZakatReminders')}
              trailing={
                <Switch
                  value={notifZakatReminders}
                  onValueChange={setNotifZakatReminders}
                  trackColor={switchTrackColor}
                  thumbColor={colors.bgElevated}
                />
              }
            />
          </View>
        </Card>
      </View>

      <Button
        variant="danger"
        fullWidth
        icon={<LogOut color={colors.onDanger} size={18} />}
        onPress={() => signOut()}
      >
        {t('profile.signOut')}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.xl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  nameEntryRow: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  section: {
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  groupCard: {
    padding: spacing.md,
    gap: 0,
  },
  divider: {
    borderTopWidth: 1,
  },
});
