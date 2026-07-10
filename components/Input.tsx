import { useCallback } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Text } from './Text';
import { toPiastres } from '@/lib/format';
import { asPiastres, type Piastres } from '@/lib/types';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

export type InputProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  helperText?: string;
  variant?: 'text' | 'numeric';
  /** Only meaningful when variant is 'numeric'. Never receives a float. */
  onChangeValue?: (piastres: Piastres) => void;
  placeholder?: string;
};

export function Input({
  label,
  value,
  onChangeText,
  error,
  helperText,
  variant = 'text',
  onChangeValue,
  placeholder,
}: InputProps) {
  const { colors } = useTheme();

  const handleChangeText = useCallback(
    (text: string) => {
      onChangeText(text);
      if (variant === 'numeric' && onChangeValue) {
        const parsed = Number.parseFloat(text);
        onChangeValue(asPiastres(Number.isFinite(parsed) ? toPiastres(parsed) : 0));
      }
    },
    [onChangeText, onChangeValue, variant],
  );

  return (
    <View style={styles.container}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={handleChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={variant === 'numeric' ? 'decimal-pad' : 'default'}
        style={[
          styles.input,
          {
            backgroundColor: colors.bgSurface,
            borderColor: error ? colors.danger : colors.border,
            color: colors.textPrimary,
          },
          // Numbers are entered left-to-right in Arabic too — the numeric
          // variant's content direction stays LTR regardless of locale.
          // `textAlign: 'auto'` (not 'left') keeps this compliant with the
          // no-physical-layout lint rule; writingDirection is what actually
          // forces LTR.
          variant === 'numeric' && { writingDirection: 'ltr', textAlign: 'auto' },
        ]}
      />
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : helperText ? (
        <Text variant="caption" color="textMuted">
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
});
