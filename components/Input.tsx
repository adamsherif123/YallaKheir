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
  /**
   * 'numeric': decimal-pad keyboard (digits + "."), for money/gram inputs.
   * 'phone': phone-pad keyboard (digits + "+"), for phone numbers —
   * decimal-pad has no "+", which a phone number needs (e.g. "+20...").
   * Never routed through onChangeValue/toPiastres — a phone number isn't
   * money.
   */
  variant?: 'text' | 'numeric' | 'phone';
  /** Only meaningful when variant is 'numeric'. Never receives a float. */
  onChangeValue?: (piastres: Piastres) => void;
  placeholder?: string;
  /** Grows to `numberOfLines` rows for long-form text (a case's story). */
  multiline?: boolean;
  /** Only meaningful when multiline. Defaults to 4. */
  numberOfLines?: number;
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
  multiline = false,
  numberOfLines = 4,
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
        keyboardType={variant === 'numeric' ? 'decimal-pad' : variant === 'phone' ? 'phone-pad' : 'default'}
        multiline={multiline}
        numberOfLines={multiline ? numberOfLines : undefined}
        style={[
          styles.input,
          {
            backgroundColor: colors.bgSurface,
            borderColor: error ? colors.danger : colors.border,
            color: colors.textPrimary,
          },
          // Numbers and phone numbers are entered left-to-right in Arabic
          // too — both variants' content direction stays LTR regardless of
          // locale. `textAlign: 'auto'` (not 'left') keeps this compliant
          // with the no-physical-layout lint rule; writingDirection is what
          // actually forces LTR.
          (variant === 'numeric' || variant === 'phone') && { writingDirection: 'ltr', textAlign: 'auto' },
          // minHeight, not height: the field starts at roughly
          // numberOfLines rows and grows with content rather than clipping
          // it. textAlignVertical is Android-only (iOS already top-aligns
          // multiline text); without it Android vertically centers the
          // first line, which looks wrong in a tall box.
          multiline && {
            minHeight: MULTILINE_ROW_HEIGHT * numberOfLines,
            paddingVertical: spacing.sm,
            textAlignVertical: 'top',
          },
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

// Approximate line box for the body type scale (16px font / 22px line
// height) plus a little breathing room — used only to give a multiline
// field a sensible starting height, not to constrain its content.
const MULTILINE_ROW_HEIGHT = 24;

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
