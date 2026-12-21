import { useMemo, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { DateTime } from 'luxon';
import { formatPrice } from '@shortcut/core';
import { Badge, Button, Card, Empty, ErrorText, H2, Loading, Muted, Screen, s } from '@/components/ui';
import { api, type Booking } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { fmt } from '@/lib/time';
import { colors } from '@/theme';

/** A barber's or manager's day at a glance, with quick actions. */
export default function ShopMode() {
  const { shopId } = useLocalSearchParams<{ shopId: string }>();
  const { memberships } = useAuth();
  const m = memberships.find((x) => x.shopId === shopId);
  const shop = useApi<{ shop: { timezone: string; name: string } }>(`/api/v1/vendor/shops/${shopId}`);
  const zone = shop.data?.shop.timezone ?? 'UTC';
  const [offset, setOffset] = useState(0);
  const day = useMemo(() => DateTime.now().setZone(zone).startOf('day').plus({ days: offset }), [zone, offset]);
  const range = `from=${encodeURIComponent(day.toUTC().toISO()!)}&to=${encodeURIComponent(day.plus({ days: 1 }).toUTC().toISO()!)}`;
  const list = useApi<{ bookings: Booking[] }>(shop.data ? `/api/v1/vendor/shops/${shopId}/bookings?${range}` : null);
  const pending = useApi<{ bookings: Booking[] }>(`/api/v1/vendor/shops/${shopId}/bookings?pending=1`);

  async function act(id: string, action: string) {
    try {
      await api(`/api/v1/vendor/bookings/${id}/action`, { method: 'POST', body: { action } });
      await Promise.all([list.reload(), pending.reload()]);
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  }

  const bookings = (list.data?.bookings ?? []).filter((b) => b.status !== 'cancelled' && b.status !== 'declined');
  return (
    <Screen>
      <Stack.Screen options={{ title: m?.shopName ?? 'Shop' }} />
      {shop.error ? <ErrorText>{shop.error}</ErrorText> : null}
      {pending.data?.bookings.length ? (
        <Card style={{ gap: 10 }}>
          <H2>Waiting for approval</H2>
          {pending.data.bookings.map((b) => (
            <View key={b.id} style={{ gap: 6 }}>
              <Text style={{ color: colors.ink }}><Text style={{ fontWeight: '600' }}>{b.clientName || 'Client'}</Text> · {b.serviceName}</Text>
              <Muted small>{fmt.dayTime(b.startsAt, zone)} with {b.barberName}</Muted>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button small title="Accept" onPress={() => act(b.id, 'accept')} /></View>
                <View style={{ flex: 1 }}><Button small variant="outline" title="Decline" onPress={() => act(b.id, 'decline')} /></View>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Button small variant="outline" title="‹ Prev" onPress={() => setOffset((o) => o - 1)} />
        <H2>{offset === 0 ? 'Today' : day.toFormat('ccc d LLL')}</H2>
        <Button small variant="outline" title="Next ›" onPress={() => setOffset((o) => o + 1)} />
      </View>
      {list.loading && !list.data ? <Loading /> : null}
      {list.data && bookings.length === 0 ? <Empty>No bookings this day.</Empty> : null}
      {bookings.map((b) => {
        const started = Date.parse(b.startsAt) <= Date.now();
        return (
          <Card key={b.id} style={{ gap: 8 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: colors.ink }}>{fmt.time(b.startsAt, zone)} · {b.clientName || 'Client'}</Text>
              <Badge status={b.status} />
            </View>
            <Muted small>{b.serviceName} with {b.barberName} · {formatPrice(b.priceCents, b.currency)} · {b.source.replace('_', '-')}</Muted>
            {b.notes ? <Muted small>“{b.notes}”</Muted> : null}
            {b.status === 'confirmed' && started ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button small title="Done" onPress={() => act(b.id, 'complete')} /></View>
                <View style={{ flex: 1 }}><Button small variant="outline" title="No-show" onPress={() => act(b.id, 'no_show')} /></View>
              </View>
            ) : null}
          </Card>
        );
      })}
      <Muted small>Signed in as {m?.role}. Manage services, staff and hours on the web dashboard.</Muted>
    </Screen>
  );
}
