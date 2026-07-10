import { Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
};

// A single filter pill — arrange several inside a horizontal ScrollView for
// the "row-scrollable" usage pattern (see kitchen-sink.tsx).
export function Chip({ label, selected = false, onPress }: ChipProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={spacing.xs}
      style={[
        styles.base,
        {
          backgroundColor: selected ? colors.primary : colors.bgSurface,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text variant="caption" color={selected ? 'onPrimary' : 'textPrimary'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
