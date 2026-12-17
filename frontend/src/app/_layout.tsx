import { FamiljenGrotesk_400Regular, FamiljenGrotesk_500Medium, useFonts } from '@expo-google-fonts/familjen-grotesk';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setLanguage } from '@/i18n';
import { StoreProvider, useStore, useTheme } from '@/lib/store';

SplashScreen.preventAutoHideAsync();

function Root() {
  const { ready, settings } = useStore();
  const { c } = useTheme();
  const [fontsLoaded, fontError] = useFonts({ FamiljenGrotesk_400Regular, FamiljenGrotesk_500Medium });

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
