import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { AuthProvider } from '@/lib/auth';
import { colors } from '@/theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export default function Root() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.ground },
            headerShadowVisible: false,
            headerTintColor: colors.ink,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.ground },
            headerBackTitle: 'Back',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ presentation: 'modal', title: 'Sign in' }} />
          <Stack.Screen name="shop/[slug]" options={{ title: '' }} />
          <Stack.Screen name="book/[slug]" options={{ title: 'Book' }} />
          <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
          <Stack.Screen name="shop-mode/[shopId]" options={{ title: 'Shop schedule' }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
