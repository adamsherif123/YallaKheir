import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { spacing } from '@/theme/tokens';

export type FieldRowProps = {
  label: string;
  value: string;
};

// A label/value line: label at the start edge, value at the end edge,
// pushed apart across the full row width. `alignSelf: 'stretch'` is
// deliberate and load-bearing — a parent that sets `alignItems` to
// anything other than the flex default ('stretch') would otherwise
// shrink this row to hug its own content, leaving space-between
// nothing to distribute and the label/value flush against each other.
// `gap` on the row is the floor: label and value never touch even when
// both are short.
//
// The value's flexShrink lives directly on the Text (not on a wrapper
// View around it) — an extra nested flexShrink container measured
// incorrectly on Android, producing missing (not just clipped) text
// for values that never actually needed to shrink. Every value in this
// app fits on one line in practice, so end-alignment falls out of
// justify-content on the row alone; textAlign is left at Text's
// default rather than forced, since RN's textAlign has no logical
// start/end value and forcing one would fight RTL instead of helping it.
export function FieldRow({ label, value }: FieldRowProps) {
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted" style={styles.label}>
        {label}
      </Text>
      <Text variant="body" style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    gap: spacing.sm,
  },
  label: {
    flexShrink: 0,
  },
  value: {
    flexShrink: 1,
  },
});
