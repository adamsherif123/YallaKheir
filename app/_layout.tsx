import { Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold } from '@expo-google-fonts/cairo';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import '@/lib/i18n';
import { AuthProvider, useAuth } from '@/lib/AuthProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

// Held until fonts AND the stored auth session resolve below, so neither a
// font swap nor a signed-in/signed-out flash ever becomes visible after the
// app appears — see the hideAsync() call in RootNavigator's effect.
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

  // Deliberately does NOT gate rendering with `if (!fontsLoaded) return null`
  // — that pattern remounts the whole tree once fonts resolve, which races
  // expo-router's internal linking/URL resolution (observed as "Can't
  // perform a React state update on a component that hasn't mounted yet"
  // from useLinking.native.js on cold start). Mounting once and letting the
  // native splash screen (opaque, held by preventAutoHideAsync above) cover
  // the loading window gives the same "nothing visible until ready"
  // guarantee without the remount race — RootNavigator below extends this
  // same approach to auth: the Stack mounts immediately, but which routes
  // its Stack.Protected guards resolve to waits for the session restore too.
  return (
    <ThemeProvider>
      <AuthProvider>
        <RootNavigator fontsReady={!!(fontsLoaded || fontError)} />
      </AuthProvider>
    </ThemeProvider>
  );
}

// Split out from RootLayout so it can call useTheme()/useAuth() — RootLayout
// itself renders ThemeProvider/AuthProvider, so it isn't inside either
// context yet. Because this component re-renders whenever colors change,
// screenOptions here is rebuilt from the CURRENT theme on every render —
// flipping dark/light updates any already-open native header immediately,
// no restart needed (unlike the RTL/I18nManager case, this isn't a
// native-root-layout property, just a style prop the header re-reads).
function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { colors, isDark } = useTheme();
  const { session, loading: authLoading } = useAuth();

  const isReady = fontsReady && !authLoading;

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync();
    }
  }, [isReady]);

  // While the stored session is still being restored, `session` is `null`
  // but that must NOT be read as "signed out" — both guards below stay
  // false during that window instead of defaulting either way, so nothing
  // route-protected briefly resolves to the wrong group. This is invisible
  // either way (the native splash screen is still covering everything,
  // since hideAsync() above only fires once authLoading is also false) —
  // "both false" is just the more honest transient state, not a visible
  // choice.
  const showAuthedRoutes = !authLoading && !!session;
  const showUnauthedRoutes = !authLoading && !session;

  return (
    <Stack
      key={isDark ? 'dark' : 'light'}
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { color: colors.textPrimary },
        headerShadowVisible: false,
        // The previous screen's title (or here, the "(tabs)" route-group
        // name, since it has none) otherwise leaks into the back button
        // as a text label — icon-only avoids that and sidesteps a text
        // back-label mirroring awkwardly under RTL.
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      {/* Must be declared explicitly, not left to auto-discovery: with
          Stack.Protected in use below, an undeclared "index" isn't
          reliably recognized as the initial route, and expo-router falls
          back to "the first available screen in the stack" — a fallback
          that resolves differently per platform (confirmed: Android
          landed on dev/rtl-check, the first unconditionally-available
          screen after the Protected blocks, while iOS happened to land on
          index correctly). Declaring it here removes the ambiguity on
          both platforms. index.tsx redirects to (tabs) or (auth)/sign-in
          itself based on session, so it's intentionally NOT wrapped in
          either Protected block below — like the dev screens, it must
          stay unconditionally reachable so it can always make that call. */}
      <Stack.Screen name="index" options={{ headerShown: false }} />

      {/* Session present -> the app. No session -> onboarding/sign-in only
          — this is Session 7's "login required" RLS decision, now actually
          enforced client-side too. case/[id], give-monthly, and
          receipt/[id] are included here (not just (tabs)) so a logged-out
          deep link to any of them redirects to sign-in rather than
          rendering a screen whose data would just fail to load under RLS
          anyway. */}
      <Stack.Protected guard={showAuthedRoutes}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="case/[id]" />
        <Stack.Screen name="donate/[id]" options={{ headerShown: true }} />
        <Stack.Screen name="give-monthly" />
        <Stack.Screen name="receipt/[id]" />
        {/* Session 10A. Guarded here only by "is logged in" — the
            is_admin check lives inside the screen itself (it redirects a
            non-admin straight out), because this Stack can't read the
            profile without re-rendering the whole navigator on every
            profile load. Neither gate is the real security boundary
            anyway: RLS is (a non-admin's INSERT is rejected by Postgres
            even if they somehow render this form). */}
        <Stack.Screen name="admin/create-case" options={{ headerShown: true }} />
      </Stack.Protected>

      <Stack.Protected guard={showUnauthedRoutes}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Screen name="dev/rtl-check" options={{ headerShown: true, title: 'RTL Check' }} />
      <Stack.Screen name="dev/kitchen-sink" options={{ headerShown: true, title: 'Kitchen Sink' }} />
    </Stack>
  );
}
