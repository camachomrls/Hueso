import InstrumentSans400 from '../assets/fonts/InstrumentSans_400Regular.ttf';
import InstrumentSans500 from '../assets/fonts/InstrumentSans_500Medium.ttf';
import InstrumentSans600 from '../assets/fonts/InstrumentSans_600SemiBold.ttf';
import PlusJakartaSans600 from '../assets/fonts/PlusJakartaSans_600SemiBold.ttf';
import PlusJakartaSans700 from '../assets/fonts/PlusJakartaSans_700Bold.ttf';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Redirect, Stack, useGlobalSearchParams, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandWordmark } from '../src/components/layout/BrandWordmark';
import { AuthProvider, useAuth } from '../src/lib/auth-context';
import { sanitizeInternalRedirect } from '../src/lib/redirect';
import { ThemeProvider, useTheme } from '../src/theme/theme-context';
import { breakpoints, radii, spacing, typography } from '../src/theme/tokens';

function RootNavigator() {
  const { user, isHydrating, bootstrapError, retryBootstrap, signOut } = useAuth();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const segments = useSegments();
  const { redirect } = useGlobalSearchParams<{ redirect?: string }>();
  const [isSlowBootstrap, setIsSlowBootstrap] = useState(false);

  useEffect(() => {
    if (!isHydrating) {
      setIsSlowBootstrap(false);
      return;
    }

    const timer = setTimeout(() => {
      setIsSlowBootstrap(true);
    }, 4000);

    return () => clearTimeout(timer);
  }, [isHydrating]);

  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_600SemiBold: PlusJakartaSans600,
    PlusJakartaSans_700Bold: PlusJakartaSans700,
    InstrumentSans_400Regular: InstrumentSans400,
    InstrumentSans_500Medium: InstrumentSans500,
    InstrumentSans_600SemiBold: InstrumentSans600,
  });

  const segList: string[] = segments;
  const inAuthGroup = segList[0] === '(auth)';
  const inResetRoute = inAuthGroup && segList[1] === 'reset-password';
  const isPublicMusicianProfile = segList[0] === 'musician' && segList[2] !== 'request';
  const usesDarkBackdrop = isDark || (inAuthGroup && width >= breakpoints.authSplit);

  if (isHydrating || (!fontsLoaded && !fontError)) {
    return (
      <View style={[styles.splash, { backgroundColor: colors.bg }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <BrandWordmark size="lg" />
        <ActivityIndicator size="large" color={colors.accent} style={styles.spinner} />
        <Text style={[styles.splashSubtitle, { color: colors.textSecondary }]}>
          {isSlowBootstrap
            ? 'Despertando el servidor de Hueso, esto puede tardar unos segundos...'
            : 'Cargando tu sesión...'}
        </Text>
      </View>
    );
  }

  if (bootstrapError && !user && !isPublicMusicianProfile) {
    return (
      <View style={[styles.splash, styles.recoveryContainer, { backgroundColor: colors.bg }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <BrandWordmark size="lg" />
        <Text style={[styles.recoveryTitle, { color: colors.textPrimary }]}>
          No pudimos conectar con el servidor
        </Text>
        <Text style={[styles.recoveryMessage, { color: colors.textSecondary }]}>
          {bootstrapError}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void retryBootstrap()}
          style={({ pressed }) => [
            styles.retryButton,
            { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.retryButtonText, { color: colors.accentText }]}>
            Reintentar conexión
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => void signOut()}
          style={({ pressed }) => [styles.switchAccountButton, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[styles.switchAccountText, { color: colors.textSecondary }]}>
            Iniciar sesión con otra cuenta
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!user && !inAuthGroup && !isPublicMusicianProfile) {
    return <Redirect href="/(auth)/login" />;
  }

  if (user && inAuthGroup && !inResetRoute) {
    const safeRedirect = sanitizeInternalRedirect(redirect);
    return <Redirect href={(safeRedirect ?? '/(tabs)') as Href} />;
  }

  return (
    <>
      <StatusBar style={usesDarkBackdrop ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="gig/[id]" />
        <Stack.Screen name="musician/[id]" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const { hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return;
    }

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal: app functions normally without a service worker.
    });
  }, []);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  spinner: {
    marginTop: spacing.sm,
  },
  splashSubtitle: {
    ...typography.caption,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  recoveryContainer: {
    paddingHorizontal: spacing.xl,
  },
  recoveryTitle: {
    ...typography.h2,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  recoveryMessage: {
    ...typography.body,
    textAlign: 'center',
    maxWidth: 420,
    marginTop: spacing.xs,
  },
  retryButton: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    minWidth: 220,
    alignItems: 'center',
  },
  retryButtonText: {
    ...typography.bodySemiBold,
  },
  switchAccountButton: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  switchAccountText: {
    ...typography.captionStrong,
  },
});
