import { Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold } from '@expo-google-fonts/cairo';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import '@/lib/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';

// Held until fonts resolve below, so a font swap never becomes visible after
// the app appears — see the hideAsync() call in the effect.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Cairo_400Regular,
    Cairo_600SemiBold,
    Cairo_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // Deliberately does NOT gate rendering with `if (!fontsLoaded) return null`
  // — that pattern remounts the whole tree once fonts resolve, which races
  // expo-router's internal linking/URL resolution (observed as "Can't
  // perform a React state update on a component that hasn't mounted yet"
  // from useLinking.native.js on cold start). Mounting once and letting the
  // native splash screen (opaque, held by preventAutoHideAsync above) cover
  // the loading window gives the same "no visible font swap" guarantee
  // without the remount race.
  return (
    <ThemeProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="dev/rtl-check" options={{ headerShown: true, title: 'RTL Check' }} />
        <Stack.Screen name="dev/kitchen-sink" options={{ headerShown: true, title: 'Kitchen Sink' }} />
      </Stack>
    </ThemeProvider>
  );
}
