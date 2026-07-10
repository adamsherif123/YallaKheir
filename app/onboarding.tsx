import { Stack, useRouter } from 'expo-router';
import { HandCoins, ShieldCheck, Sparkles } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

const SLIDES = [
  { icon: Sparkles, titleKey: 'onboarding.slide1Title', bodyKey: 'onboarding.slide1Body' },
  { icon: HandCoins, titleKey: 'onboarding.slide2Title', bodyKey: 'onboarding.slide2Body' },
  { icon: ShieldCheck, titleKey: 'onboarding.slide3Title', bodyKey: 'onboarding.slide3Body' },
] as const;

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [pagerWidth, setPagerWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);

  const isLast = activeIndex === SLIDES.length - 1;

  // Onboarding/auth aren't wired into the app's launch flow yet (no
  // "first launch shows onboarding" gating) — that comes with real auth
  // in a later session. This screen just needs somewhere to go.
  const goToSignIn = () => router.replace('/sign-in');

  const handleNext = () => {
    if (isLast) {
      goToSignIn();
      return;
    }
    const nextIndex = activeIndex + 1;
    scrollRef.current?.scrollTo({ x: nextIndex * pagerWidth, animated: true });
    setActiveIndex(nextIndex);
  };

  const handleMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pagerWidth === 0) return;
    setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / pagerWidth));
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.skipRow}>
        <Button variant="ghost" size="sm" onPress={goToSignIn}>
          {t('onboarding.skip')}
        </Button>
      </View>

      <View style={styles.pagerWrap} onLayout={(e) => setPagerWidth(e.nativeEvent.layout.width)}>
        {pagerWidth > 0 ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleMomentumScrollEnd}
          >
            {SLIDES.map((slide) => (
              <View key={slide.titleKey} style={[styles.slide, { width: pagerWidth }]}>
                <View style={[styles.iconWrap, { backgroundColor: colors.bgSurface }]}>
                  <slide.icon color={colors.primary} size={48} />
                </View>
                <Text variant="h1" align="center">
                  {t(slide.titleKey)}
                </Text>
                <Text variant="body" color="textSecondary" align="center">
                  {t(slide.bodyKey)}
                </Text>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>

      <View style={styles.dotsRow}>
        {SLIDES.map((slide, index) => (
          <View
            key={slide.titleKey}
            style={[
              styles.dot,
              { backgroundColor: index === activeIndex ? colors.primary : colors.border },
            ]}
          />
        ))}
      </View>

      <View style={styles.footer}>
        <Button variant="primary" fullWidth onPress={handleNext}>
          {isLast ? t('onboarding.getStarted') : t('onboarding.next')}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  skipRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
  },
  pagerWrap: {
    flex: 1,
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  footer: {
    padding: spacing.md,
  },
});
