import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShopRow } from '@/components/ShopRow';
import { Card, Chip, DateTile, Empty, ErrorText, H1, H2, Loading, s } from '@/components/ui';
import type { Booking, ShopCard } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { fmt } from '@/lib/time';
import { colors } from '@/theme';

const FILTERS = [
  ['All', ''],
  ['Fade', 'fade'],
  ['Beard', 'beard'],
  ['Shave', 'shave'],
  ['Kids', 'kids'],
] as const;

export default function Explore() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const shops = useApi<{ shops: ShopCard[] }>(`/api/v1/shops?limit=30${query ? `&q=${encodeURIComponent(query)}` : ''}`);
  const bookings = useApi<{ upcoming: Booking[] }>(user ? '/api/v1/bookings' : null);
  const next = user ? bookings.data?.upcoming[0] : undefined;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink }}>short<Text style={{ color: colors.accent }}>cut</Text></Text>
        <H1>Book your next cut</H1>
        <TextInput
          style={s.input}
          placeholder="Search shops or services"
          placeholderTextColor={colors.muted}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => setQuery(q.trim())}
          returnKeyType="search"
          accessibilityLabel="Search shops or services"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(([label, value]) => <Chip key={label} label={label} on={query === value} onPress={() => { setQ(value); setQuery(value); }} />)}
        </ScrollView>
        {next ? (
          <Pressable onPress={() => router.push(`/booking/${next.id}`)}>
            <Card dark style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <DateTile dow={fmt.dow(next.startsAt, next.shopTimezone)} dom={fmt.dom(next.startsAt, next.shopTimezone)} />
              <View style={{ gap: 3, flex: 1 }}>
                <Text style={{ color: colors.mutedOnInk, fontSize: 12 }}>Your next booking · {fmt.time(next.startsAt, next.shopTimezone)}</Text>
                <Text style={{ color: '#fff', fontWeight: '600' }}>{next.serviceName} with {next.barberName}</Text>
                <Text style={{ color: colors.mutedOnInk, fontSize: 13 }}>{next.shopName}</Text>
              </View>
            </Card>
          </Pressable>
        ) : null}
        <H2>{query ? `Shops for "${query}"` : 'Shops near you'}</H2>
        {shops.error ? <ErrorText>{shops.error}</ErrorText> : null}
        {shops.loading && !shops.data ? <Loading /> : null}
        {shops.data?.shops.length === 0 ? <Empty>No shops match that yet.</Empty> : null}
        <View style={{ gap: 10 }}>{shops.data?.shops.map((shop, i) => <ShopRow key={shop.id} shop={shop} index={i} />)}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
