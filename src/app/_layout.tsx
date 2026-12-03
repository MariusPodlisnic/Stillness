import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { ProPaywallModal } from '@/components/cozy/ProPaywallModal';
import { StillnessProvider, useStillness } from '@/context/StillnessContext';
import { CozyThemeProvider, useCozyTheme } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { ready, preferences } = useStillness();
  const { palette } = useCozyTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!preferences.onboardingCompleted && !inOnboarding) {
      router.replace('/onboarding');
    } else if (preferences.onboardingCompleted && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [ready, preferences.onboardingCompleted, segments, router]);

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.background,
        }}
      >
        <ActivityIndicator color={palette.primary} size="large" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
      </Stack>
      <ProPaywallModal />
    </>
  );
}

function ThemeBridge({ children }: { children: React.ReactNode }) {
  const { preferences } = useStillness();
  return <CozyThemeProvider themeId={preferences.themeId}>{children}</CozyThemeProvider>;
}

export default function RootLayout() {
  return (
    <StillnessProvider>
      <ThemeBridge>
        <RootNavigator />
      </ThemeBridge>
    </StillnessProvider>
  );
}
