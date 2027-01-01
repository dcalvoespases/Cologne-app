import { FamiljenGrotesk_400Regular, FamiljenGrotesk_700Bold, useFonts } from '@expo-google-fonts/familjen-grotesk';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setLanguage } from '@/i18n';
import { StoreProvider, useStore, useTheme } from '@/lib/store';

SplashScreen.preventAutoHideAsync();

// Lets the installed browser version open without the server; browsers only offer this on a secure address.
if (Platform.OS === 'web' && !__DEV__ && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);

function Root() {
  const { ready, settings } = useStore();
  const { c } = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    FamiljenGrotesk_400Regular, FamiljenGrotesk_700Bold,
    // The names on the bottom bar
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    SofiaNarrow: require('@fontsource/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-700-normal.woff2'),
  });

  useEffect(() => { setLanguage(settings.language); }, [settings.language]);
  useEffect(() => { if (ready && (fontsLoaded || fontError)) SplashScreen.hideAsync(); }, [ready, fontsLoaded, fontError]);

  if (!ready || !(fontsLoaded || fontError)) return null;
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right', fullScreenGestureEnabled: true }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
