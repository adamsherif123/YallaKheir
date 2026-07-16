import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { spacing } from '@/theme/tokens';

export type EmptyStateProps = {
  title: string;
  body?: string;
};

// A successful fetch that legitimately returned zero rows — the cloud DB
// starts empty (Session 9), so every list in this app renders this until
// Session 10's admin panel seeds real data. This must look intentional,
// not like a broken screen — hence real copy via `title`/`body`, never a
// bare blank space.
export function EmptyState({ title, body }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Text variant="h2" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="body" color="textSecondary" align="center">
          {body}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.xs,
  },
});
