import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold';
import { useFonts } from 'expo-font';
import { ThemeProvider, enableEntranceAnimations, palettes, useTheme } from '@chess-open/ui';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { EngineHost } from '@/components/EngineHost';
import { applyLanguage } from '@/i18n';
import { preloadSounds } from '@/services/feedback';
import { startSync } from '@/services/sync';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const theme = useSettings((s) => s.theme);
  const animationSpeed = useSettings((s) => s.animationSpeed);
  const language = useSettings((s) => s.language);
  const soundSet = useSettings((s) => s.soundSet);
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });
  // Web renders immediately (static HTML) and is revealed once fonts are in.
  const ready = fontsLoaded || !!fontError || Platform.OS === 'web';
  // Web: the pre-rendered HTML is Russian; the user's language is applied only
  // after hydration has fully finished (otherwise React reports a text mismatch).
  const [settled, setSettled] = useState(Platform.OS !== 'web');
  const onSettled = useCallback(() => setSettled(true), []);
  const revealed = useWebReveal(fontsLoaded || !!fontError, onSettled);

  useEffect(() => {
    // Web: settings are read after hydration so pre-rendered HTML matches.
    if (Platform.OS === 'web') {
      void Promise.all([useSettings.persist.rehydrate(), useProgress.persist.rehydrate()]).then(
        startSync,
      );
    } else {
      startSync();
    }
  }, []);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  useEffect(() => {
    if (settled) applyLanguage(language);
  }, [language, settled]);
  useEffect(() => preloadSounds(soundSet), [soundSet]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palettes.dark.background }}>
      <Animated.View style={{ flex: 1, opacity: revealed }}>
        <ThemeProvider preference={theme} animationSpeed={animationSpeed}>
          <ThemedNavigation />
        </ThemeProvider>
      </Animated.View>
      <EngineHost />
    </GestureHandlerRootView>
  );
}

/**
 * Web only: the statically pre-rendered page stays transparent until it has
 * hydrated, read the real window size and loaded the fonts (max 1.5 s), then
 * fades in once — no layout jumps or font swaps are visible. Native: always 1.
 */
function useWebReveal(fontsReady: boolean, onSettled: () => void): Animated.Value | number {
  const [opacity] = useState(() => new Animated.Value(Platform.OS === 'web' ? 0 : 1));
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const id = setTimeout(() => setTimedOut(true), 1500);
    return () => clearTimeout(id);
  }, []);
  const go = Platform.OS === 'web' && (fontsReady || timedOut);
  useEffect(() => {
    if (!go) return;
    // Boards and other measured views settle a few frames after hydration;
    // wait for that, then fade in once.
    // Hydration (incl. lazy Suspense boundaries) is over by now: switch to the
    // user's language while still hidden, then fade in.
    let fade: ReturnType<typeof setTimeout> | undefined;
    let idle: number | undefined;
    const settle = () => {
      onSettled();
      fade = setTimeout(() => {
        Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: false }).start(() =>
          enableEntranceAnimations(),
        );
      }, 80);
    };
    // Hydration runs in scheduler slices (cached reloads start it sooner and lazy
    // routes finish later): wait until the main thread is idle before switching.
    const id = setTimeout(() => {
      const ric = (
        globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
      ).requestIdleCallback;
      if (ric) idle = ric(settle, { timeout: 2000 });
      else settle();
    }, 300);
    return () => {
      clearTimeout(id);
      const cic = (globalThis as { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback;
      if (idle !== undefined && cic) cic(idle);
      if (fade) clearTimeout(fade);
    };
  }, [go, opacity, onSettled]);
  return opacity;
}

/** Bridges our design tokens into React Navigation and hosts the root stack. */
function ThemedNavigation() {
  const t = useTheme();

  const navTheme = useMemo(() => {
    const base = t.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: t.colors.accent,
        background: t.colors.background,
        card: t.colors.surface,
        text: t.colors.text,
        border: t.colors.border,
        notification: t.colors.danger,
      },
    };
  }, [t]);

  // Web: page background (overscroll, PWA chrome) follows the app theme.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.background = t.colors.background;
    document.body.style.background = t.colors.background;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', t.colors.background);
  }, [t.colors.background]);

  return (
    <NavigationThemeProvider value={navTheme}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.colors.background },
          animation: t.animationsDisabled ? 'none' : 'slide_from_right',
          animationDuration: t.durations.screenTransition,
        }}
      />
    </NavigationThemeProvider>
  );
}
