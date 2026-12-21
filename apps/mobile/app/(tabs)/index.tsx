import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShopRow } from '@/components/ShopRow';
import { Card, Chip, DateTile, Empty, ErrorText, H1, H2, Loading, s } from '@/components/ui';
import type { Booking, ShopCard } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { useI18n } from '@/lib/i18n';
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
  const { t, date } = useI18n();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const shops = useApi<{ shops: ShopCard[] }>(`/api/v1/shops?limit=30${query ? `&q=${encodeURIComponent(query)}` : ''}`);
  const bookings = useApi<{ upcoming: Booking[] }>(user ? '/api/v1/bookings' : null);
  const next = user ? bookings.data?.upcoming[0] : undefined;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.ink }}>short<Text style={{ color: colors.accent }}>cut</Text></Text>
        <H1>{t('Book your next cut')}</H1>
        <TextInput
          style={s.input}
          placeholder={t('Search shops or services')}
          placeholderTextColor={colors.muted}
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => setQuery(q.trim())}
          returnKeyType="search"
          accessibilityLabel={t('Search shops or services')}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(([label, value]) => <Chip key={label} label={t(label)} on={query === value} onPress={() => { setQ(value); setQuery(value); }} />)}
        </ScrollView>
        {next ? (
          <Pressable onPress={() => router.push(`/booking/${next.id}`)}>
            <Card dark style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <DateTile dow={date.dow(next.startsAt, next.shopTimezone)} dom={date.dom(next.startsAt, next.shopTimezone)} />
              <View style={{ gap: 3, flex: 1 }}>
                <Text style={{ color: colors.mutedOnInk, fontSize: 12 }}>{t('Your next booking')} · {date.time(next.startsAt, next.shopTimezone)}</Text>
                <Text style={{ color: '#fff', fontWeight: '600' }}>{t('{service} with {barber}', { service: next.serviceName, barber: next.barberName })}</Text>
                <Text style={{ color: colors.mutedOnInk, fontSize: 13 }}>{next.shopName}</Text>
              </View>
            </Card>
          </Pressable>
        ) : null}
        <H2>{query ? t('Shops for "{query}"', { query }) : t('Shops near you')}</H2>
        {shops.error ? <ErrorText>{shops.error}</ErrorText> : null}
        {shops.loading && !shops.data ? <Loading /> : null}
        {shops.data?.shops.length === 0 ? <Empty>{t('No shops match that yet.')}</Empty> : null}
        <View style={{ gap: 10 }}>{shops.data?.shops.map((shop, i) => <ShopRow key={shop.id} shop={shop} index={i} />)}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
