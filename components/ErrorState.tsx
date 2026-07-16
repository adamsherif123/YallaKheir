import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from './Button';
import { Text } from './Text';
import { spacing } from '@/theme/tokens';

export type ErrorStateProps = {
  onRetry?: () => void;
};

// A fetch failure (network, RLS denial, server error) — deliberately a
// different component from EmptyState, which is for a *successful* fetch
// that legitimately returned zero rows. Conflating the two would make an
// empty cloud DB indistinguishable from a broken one.
export function ErrorState({ onRetry }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <Text variant="body" color="danger" align="center">
        {t('common.errorGeneric')}
      </Text>
      {onRetry ? (
        <Button variant="secondary" onPress={onRetry}>
          {t('common.retry')}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
});
