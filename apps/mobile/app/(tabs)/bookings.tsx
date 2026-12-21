import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, DateTile, Empty, ErrorText, H2, Loading, Muted, Screen, s } from '@/components/ui';
import type { Booking } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/theme';

function Row({ b }: { b: Booking }) {
  const { t, date, price } = useI18n();
  const active = b.status === 'confirmed' || b.status === 'pending';
  return (
    <Pressable onPress={() => router.push(`/booking/${b.id}`)} style={[s.card, s.row]}>
      <DateTile dow={date.dow(b.startsAt, b.shopTimezone)} dom={date.dom(b.startsAt, b.shopTimezone)} dim={!active} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontWeight: '600', color: colors.ink }}>{t('{service} with {barber}', { service: b.serviceName, barber: b.barberName })}</Text>
        <Muted small>{b.shopName} · {date.time(b.startsAt, b.shopTimezone)}</Muted>
        <Badge status={b.status} />
      </View>
      <Text style={{ fontWeight: '600', color: colors.ink }}>{price(b.priceCents, b.currency)}</Text>
    </Pressable>
  );
}

export default function Bookings() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { data, error, loading } = useApi<{ upcoming: Booking[]; past: Booking[] }>(user ? '/api/v1/bookings' : null);
  if (!user) {
    return (
      <Screen>
        <Empty>{t('Sign in to see your bookings.')}</Empty>
        <Button title={t('Sign in')} onPress={() => router.push('/login')} />
      </Screen>
    );
  }
  return (
    <Screen>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {loading && !data ? <Loading /> : null}
      <H2>{t('Upcoming')}</H2>
      {data?.upcoming.length === 0 ? <Empty>{t('Nothing booked yet.')}</Empty> : null}
      {data?.upcoming.map((b) => <Row key={b.id} b={b} />)}
      {data?.past.length ? <H2>{t('Past')}</H2> : null}
      {data?.past.map((b) => <Row key={b.id} b={b} />)}
    </Screen>
  );
}
