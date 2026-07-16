import { Stack } from 'expo-router';

import { useTheme } from '@/theme/ThemeProvider';

// Without this file, expo-router can't resolve "(auth)" as a single nested
// route — app/_layout.tsx's <Stack.Screen name="(auth)" /> needs a group
// layout to attach to, or sign-in/sign-up/verify-otp register as flat
// top-level routes ("(auth)/sign-in" etc.) and expo-router warns 'No route
// named "(auth)" exists in nested children'.
//
// This Stack's screenOptions deliberately mirror the root navigator's
// theming exactly (same fields, same `key` remount trick) — a nested Stack
// does NOT inherit a parent Stack's screenOptions, so without this, the
// auth screens' headers would silently fall back to React Navigation's
// unthemed default the moment this group layout exists. Each screen
// (sign-in.tsx, sign-up.tsx, verify-otp.tsx) still sets its own
// headerShown/title locally via its own inline <Stack.Screen>, exactly as
// before — that pattern resolves against whichever Stack is nearest, so it
// keeps working unchanged whether that's this one or the root's.
export default function AuthLayout() {
  const { colors, isDark } = useTheme();

  return (
    <Stack
      key={isDark ? 'dark' : 'light'}
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { color: colors.textPrimary },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
      }}
    />
  );
}
