import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

// Hoisted to module scope: motion.easing.entrance never changes, so this
// curve is built once rather than on every render (which would also make it
// a new dependency-array identity each time, retriggering the effect below).
const ENTRANCE_EASING = Easing.bezier(...motion.easing.entrance);

export type ProgressBarProps = {
  /**
   * A fraction. percentFunded() is unclamped by design (an overfunded case
   * can exceed 1) — this component clamps to [0, 1] internally so the fill
   * never renders past its own container.
   */
  value: number;
  height?: number;
};

export function ProgressBar({ value, height = 8 }: ProgressBarProps) {
  const { colors } = useTheme();
  const clamped = Math.min(1, Math.max(0, value));
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(clamped, { duration: motion.base, easing: ENTRANCE_EASING });
  }, [clamped, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: colors.progressTrack, height, borderRadius: height / 2 },
      ]}
    >
      <Animated.View
        style={[styles.fill, { backgroundColor: colors.progressFill, borderRadius: height / 2 }, animatedStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});
