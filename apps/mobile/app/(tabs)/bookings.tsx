import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatPrice } from '@shortcut/core';
import { Badge, Button, DateTile, Empty, ErrorText, H2, Loading, Muted, Screen, s } from '@/components/ui';
import type { Booking } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { fmt } from '@/lib/time';
import { colors } from '@/theme';

function Row({ b }: { b: Booking }) {
  const active = b.status === 'confirmed' || b.status === 'pending';
  return (
    <Pressable onPress={() => router.push(`/booking/${b.id}`)} style={[s.card, s.row]}>
      <DateTile dow={fmt.dow(b.startsAt, b.shopTimezone)} dom={fmt.dom(b.startsAt, b.shopTimezone)} dim={!active} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontWeight: '600', color: colors.ink }}>{b.serviceName} with {b.barberName}</Text>
        <Muted small>{b.shopName} · {fmt.time(b.startsAt, b.shopTimezone)}</Muted>
        <Badge status={b.status} />
      </View>
      <Text style={{ fontWeight: '600', color: colors.ink }}>{formatPrice(b.priceCents, b.currency)}</Text>
    </Pressable>
  );
}

export default function Bookings() {
  const { user } = useAuth();
  const { data, error, loading } = useApi<{ upcoming: Booking[]; past: Booking[] }>(user ? '/api/v1/bookings' : null);
  if (!user) {
    return (
      <Screen>
        <Empty>Sign in to see your bookings.</Empty>
        <Button title="Sign in" onPress={() => router.push('/login')} />
      </Screen>
    );
  }
  return (
    <Screen>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {loading && !data ? <Loading /> : null}
      <H2>Upcoming</H2>
      {data?.upcoming.length === 0 ? <Empty>Nothing booked yet.</Empty> : null}
      {data?.upcoming.map((b) => <Row key={b.id} b={b} />)}
      {data?.past.length ? <H2>Past</H2> : null}
      {data?.past.map((b) => <Row key={b.id} b={b} />)}
    </Screen>
  );
}
