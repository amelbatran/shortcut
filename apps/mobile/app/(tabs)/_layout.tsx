import { Tabs } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const icon = (d: 'explore' | 'bookings' | 'saved' | 'profile') => ({ color }: { color: unknown }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={String(color ?? colors.ink)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {d === 'explore' ? <><Circle cx={12} cy={12} r={9} /><Path d="M15.5 8.5l-2 5-5 2 2-5z" /></> : null}
    {d === 'bookings' ? <><Rect x={3.5} y={5} width={17} height={15} rx={2} /><Path d="M3.5 10h17M8 3v4M16 3v4" /></> : null}
    {d === 'saved' ? <Path d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20z" /> : null}
    {d === 'profile' ? <><Circle cx={12} cy={8} r={4} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></> : null}
  </Svg>
);

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 64 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 6 },
        // Arabic glyphs sit taller than Latin ones: give labels room so they aren't clipped.
        tabBarLabelStyle: { fontSize: 11, lineHeight: 16, paddingBottom: 2 },
        headerStyle: { backgroundColor: colors.ground },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700' },
        sceneStyle: { backgroundColor: colors.ground },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('Explore'), headerShown: false, tabBarIcon: icon('explore') }} />
      <Tabs.Screen name="bookings" options={{ title: t('Bookings'), tabBarIcon: icon('bookings') }} />
      <Tabs.Screen name="saved" options={{ title: t('Saved'), tabBarIcon: icon('saved') }} />
      <Tabs.Screen name="profile" options={{ title: t('Profile'), tabBarIcon: icon('profile') }} />
    </Tabs>
  );
}
