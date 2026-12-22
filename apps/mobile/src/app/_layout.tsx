import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider, useI18n } from '@/lib/i18n';
import { QueryProvider } from '@/lib/query';
import { useTheme, ThemeProvider, font, FONT_FILES } from '@/components/theme';
import { useFonts } from 'expo-font';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
// Fade the native splash out instead of cutting to the first screen.
try {
  SplashScreen.setOptions({ duration: 300, fade: true });
} catch {}

/** The web/PWA launch screen lives in public/index.html; fade it out once the app can draw. */
function hideWebLaunch() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const el = document.getElementById('launch');
  if (!el) return;
  el.classList.add('hide');
  setTimeout(() => el.remove(), 400);
}

function Navigator() {
  const { C, dark } = useTheme();
  const { ready: authReady } = useAuth();
  const { t } = useI18n();
  // Fonts ship inside the app, so this resolves almost at once. If loading ever
  // fails, carry on with the system font rather than holding the splash.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const ready = authReady && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync().catch(() => undefined);
    hideWebLaunch();
  }, [ready]);
  if (!fontsLoaded && !fontError) return null;

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.paper },
          headerTintColor: C.leaf,
          headerTitleStyle: { color: C.ink, ...font('700') },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: C.paper },
          headerBackTitle: t('common.back'),
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="topic/[id]" options={{ title: '' }} />
        <Stack.Screen name="article/[slug]" options={{ title: '' }} />
        <Stack.Screen name="quiz/play" options={{ title: t('quiz.title'), gestureEnabled: false }} />
        <Stack.Screen name="scan/label" options={{ title: t('scan.label') }} />
        <Stack.Screen name="scan/meal" options={{ title: t('scan.meal') }} />
        <Stack.Screen name="scan/manual" options={{ title: t('scan.manualTitle') }} />
        <Stack.Screen name="alert/[id]" options={{ title: t('alerts.title') }} />
        <Stack.Screen name="auth/index" options={{ title: t('auth.title'), presentation: 'modal' }} />
        <Stack.Screen name="about" options={{ title: t('profile.about') }} />
        <Stack.Screen name="topics" options={{ title: t('tabs.learn') }} />
        <Stack.Screen name="facts" options={{ title: t('facts.title') }} />
        <Stack.Screen name="health-worker" options={{ title: t('clinical.title') }} />
        <Stack.Screen name="fact/[slug]" options={{ title: '' }} />
        <Stack.Screen name="quiz/index" options={{ title: t('tabs.quiz') }} />
        <Stack.Screen name="settings" options={{ title: t('nav.settings') }} />
        <Stack.Screen name="profile" options={{ title: t('nav.settings') }} />
        <Stack.Screen name="alerts" options={{ title: t('tabs.alerts') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryProvider>
        <I18nProvider>
          <AuthProvider>
            <ThemeProvider>
              <Navigator />
            </ThemeProvider>
          </AuthProvider>
        </I18nProvider>
      </QueryProvider>
    </SafeAreaProvider>
  );
}
