import { useState } from 'react';
import { Alert, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { formatDuration, formatPrice } from '@shortcut/core';
import { Badge, Button, Card, DateTile, ErrorText, H1, H2, Loading, Muted, Screen, s } from '@/components/ui';
import { api, type Booking, type Policy } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { fmt } from '@/lib/time';
import { colors } from '@/theme';

const TITLE: Record<string, string> = { confirmed: "You're booked", pending: 'Request sent', cancelled: 'Booking cancelled', declined: 'The shop declined', completed: 'Thanks for visiting', no_show: 'Missed appointment' };

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useApi<{ booking: Booking; policy: Policy; canChange: boolean }>(`/api/v1/bookings/${id}`);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  if (error) return <Screen><ErrorText>{error}</ErrorText></Screen>;
  if (!data) return <Screen><Loading /></Screen>;
  const b = data.booking;
  const zone = b.shopTimezone;
  const active = b.status === 'confirmed' || b.status === 'pending';

  const cancel = () =>
    Alert.alert('Cancel this booking?', undefined, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel booking', style: 'destructive', onPress: async () => {
        try { await api(`/api/v1/bookings/${b.id}/cancel`, { method: 'POST', body: {} }); await reload(); } catch (e) { Alert.alert('Could not cancel', e instanceof Error ? e.message : ''); }
      } },
    ]);

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <H1>{TITLE[b.status]}</H1>
        <Badge status={b.status} />
        {b.status === 'confirmed' ? <Muted small>We'll remind you 24 hours and 2 hours before.</Muted> : null}
        {b.statusReason ? <Muted small>Reason: {b.statusReason}</Muted> : null}
      </View>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View style={[s.row, { backgroundColor: colors.ink, padding: 16 }]}>
          <DateTile dow={fmt.dow(b.startsAt, zone)} dom={fmt.dom(b.startsAt, zone)} />
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>{fmt.time(b.startsAt, zone)} – {fmt.time(b.endsAt, zone)}</Text>
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          <Row k="Service" v={`${b.serviceName} · ${formatDuration(b.durationMin)}`} />
          <Row k="Barber" v={b.barberName} />
          <Pressable onPress={() => router.push(`/shop/${b.shopSlug}`)}><Row k="Shop" v={`${b.shopName}\n${b.shopAddress}`} /></Pressable>
          <Row k="Pay" v={`${formatPrice(b.priceCents, b.currency)} at the shop`} />
          {b.notes ? <Row k="Notes" v={b.notes} /> : null}
        </View>
      </Card>
      {active ? <Button variant="outline" title="Directions" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.shopName}, ${b.shopAddress}`)}`)} /> : null}
      {active && data.canChange ? (
        <>
          {b.status === 'confirmed' ? <Button variant="outline" title="Reschedule" onPress={() => router.push({ pathname: '/book/[slug]', params: { slug: b.shopSlug, serviceId: b.serviceId, barberId: b.barberId, rescheduleId: b.id } })} /> : null}
          <Button variant="danger" title="Cancel booking" onPress={cancel} />
        </>
      ) : null}
      {active && !data.canChange ? <Muted small>It's less than {data.policy.cancelWindowHours} hours before your booking. Call the shop to change it.</Muted> : null}
      {b.status === 'completed' && !b.hasReview && !msg ? (
        <Card style={{ gap: 12 }}>
          <H2>How was it?</H2>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setRating(n)} accessibilityLabel={`${n} stars`} accessibilityRole="button">
                <Text style={{ fontSize: 32, color: n <= rating ? colors.ink : colors.line }}>★</Text>
              </Pressable>
            ))}
          </View>
          <TextInput style={[s.input, { minHeight: 70 }]} multiline value={comment} onChangeText={setComment} placeholder="Anything to add?" placeholderTextColor={colors.muted} />
          <Button title="Post review" onPress={async () => {
            try { await api(`/api/v1/bookings/${b.id}/review`, { method: 'POST', body: { rating, comment } }); setMsg('Thanks for your review!'); } catch (e) { Alert.alert('Could not post', e instanceof Error ? e.message : ''); }
          }} />
        </Card>
      ) : null}
      {msg ? <Muted>{msg}</Muted> : null}
      {!active ? <Button variant="primary" title="Book again" onPress={() => router.push({ pathname: '/book/[slug]', params: { slug: b.shopSlug, serviceId: b.serviceId, barberId: b.barberId } })} /> : null}
    </Screen>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Text style={{ width: 70, color: colors.muted }}>{k}</Text>
      <Text style={{ flex: 1, color: colors.ink, fontWeight: '500' }}>{v}</Text>
    </View>
  );
}
