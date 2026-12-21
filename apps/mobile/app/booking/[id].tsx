import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, DateTile, ErrorText, H1, H2, Loading, Muted, Screen, s } from '@/components/ui';
import { api, type Booking, type BookingPayment, type Policy } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/theme';

const TITLE: Record<string, string> = { confirmed: "You're booked", pending: 'Request sent', cancelled: 'Booking cancelled', declined: 'The shop declined', completed: 'Thanks for visiting', no_show: 'Missed appointment' };

export default function BookingDetail() {
  const { id, payment: paymentParam } = useLocalSearchParams<{ id: string; payment?: string }>();
  const { data, error, reload } = useApi<{ booking: Booking; policy: Policy; canChange: boolean; payment?: BookingPayment }>(`/api/v1/bookings/${id}`);
  // Coming back from the payment page: fetch the new state.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void reload());
    return () => sub.remove();
  }, [reload]);
  useEffect(() => {
    if (paymentParam) void reload();
  }, [paymentParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [paying, setPaying] = useState(false);
  const { t, tn, date, price, duration } = useI18n();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  if (error) return <Screen><ErrorText>{error}</ErrorText></Screen>;
  if (!data) return <Screen><Loading /></Screen>;
  const b = data.booking;
  const zone = b.shopTimezone;
  const active = b.status === 'confirmed' || b.status === 'pending';
  const pay = data.payment;
  const awaiting = b.paymentStatus === 'awaiting' && active;
  const paid = b.paidCents ?? 0;
  const payLine =
    paid >= b.priceCents && paid > 0 ? t('Paid online: {paid}', { paid: price(paid, b.currency) })
    : paid > 0 ? t('{paid} paid online · {due} at the shop', { paid: price(paid, b.currency), due: price(b.priceCents - paid, b.currency) })
    : awaiting && pay ? t('{now} now · {due} at the shop', { now: price(pay.holdAmountCents, b.currency), due: price(Math.max(0, b.priceCents - pay.holdAmountCents), b.currency) })
    : t('{price} at the shop', { price: price(b.priceCents, b.currency) });
  const startPayment = async () => {
    setPaying(true);
    try {
      const r = await api<{ checkoutUrl: string }>(`/api/v1/bookings/${b.id}/pay`, { method: 'POST', body: { returnTo: 'app' } });
      await Linking.openURL(r.checkoutUrl);
    } catch (e) {
      Alert.alert(t('Could not open the payment page'), e instanceof Error ? e.message : '');
    } finally {
      setPaying(false);
    }
  };

  const cancel = () =>
    Alert.alert(t('Cancel this booking?'), undefined, [
      { text: t('Keep it'), style: 'cancel' },
      { text: t('Cancel booking'), style: 'destructive', onPress: async () => {
        try { await api(`/api/v1/bookings/${b.id}/cancel`, { method: 'POST', body: {} }); await reload(); } catch (e) { Alert.alert(t('Could not cancel'), e instanceof Error ? e.message : ''); }
      } },
    ]);

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <H1>{awaiting ? t('Finish paying to book') : t(TITLE[b.status] ?? '')}</H1>
        {awaiting ? null : <Badge status={b.status} />}
        {awaiting && b.holdExpiresAt ? <Muted small>{t("We're holding this time for you until {time}.", { time: date.time(b.holdExpiresAt, zone) })}</Muted> : null}
        {paymentParam === 'failed' && awaiting ? <ErrorText>{t('The payment did not go through. You have not been charged. Try again.')}</ErrorText> : null}
        {paymentParam === 'paid' && paid > 0 ? <Muted small>{t('Payment received. Thank you!')}</Muted> : null}
        {b.status === 'confirmed' && !awaiting ? <Muted small>{t("We'll remind you 24 hours and 2 hours before.")}</Muted> : null}
        {b.statusReason ? <Muted small>{t('Reason: {reason}', { reason: b.statusReason })}</Muted> : null}
      </View>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View style={[s.row, { backgroundColor: colors.ink, padding: 16 }]}>
          <DateTile dow={date.dow(b.startsAt, zone)} dom={date.dom(b.startsAt, zone)} />
          <Text style={{ color: colors.onInk, fontSize: 20, fontWeight: '700' }}>{date.time(b.startsAt, zone)} – {date.time(b.endsAt, zone)}</Text>
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          <Row k={t('Service')} v={`${b.serviceName} · ${duration(b.durationMin)}`} />
          <Row k={t('Barber')} v={b.barberName} />
          <Pressable onPress={() => router.push(`/shop/${b.shopSlug}`)}><Row k={t('Shop')} v={`${b.shopName}\n${b.shopAddress}`} /></Pressable>
          <Row k={t('Pay')} v={pay && pay.refundedCents > 0 ? `${payLine}\n${t('{amount} refunded to you', { amount: price(pay.refundedCents, b.currency) })}` : payLine} />
          {b.notes ? <Row k={t('Notes')} v={b.notes} /> : null}
        </View>
      </Card>
      {awaiting && pay ? <Button variant="primary" busy={paying} title={t('Pay {amount}', { amount: price(pay.holdAmountCents, b.currency) })} onPress={startPayment} /> : null}
      {pay?.canPayAhead ? <Button variant="outline" busy={paying} title={t('Pay {amount} online now', { amount: price(b.priceCents - paid, b.currency) })} onPress={startPayment} /> : null}
      {active ? <Button variant="outline" title={t('Directions')} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.shopName}, ${b.shopAddress}`)}`)} /> : null}
      {active && data.canChange ? (
        <>
          {b.status === 'confirmed' && !awaiting ? <Button variant="outline" title={t('Reschedule')} onPress={() => router.push({ pathname: '/book/[slug]', params: { slug: b.shopSlug, serviceId: b.serviceId, barberId: b.barberId, rescheduleId: b.id } })} /> : null}
          <Button variant="danger" title={t('Cancel booking')} onPress={cancel} />
        </>
      ) : null}
      {active && !data.canChange ? <Muted small>{t("It's less than {n} hours before your booking. Call the shop to change it.", { n: data.policy.cancelWindowHours })}</Muted> : null}
      {b.status === 'completed' && !b.hasReview && !msg ? (
        <Card style={{ gap: 12 }}>
          <H2>{t('How was it?')}</H2>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setRating(n)} accessibilityLabel={tn('{n} stars', n)} accessibilityRole="button">
                <Text style={{ fontSize: 32, color: n <= rating ? colors.ink : colors.line }}>★</Text>
              </Pressable>
            ))}
          </View>
          <TextInput style={[s.input, { minHeight: 70 }]} multiline value={comment} onChangeText={setComment} placeholder={t('Anything to add?')} placeholderTextColor={colors.muted} />
          <Button title={t('Post review')} onPress={async () => {
            try { await api(`/api/v1/bookings/${b.id}/review`, { method: 'POST', body: { rating, comment } }); setMsg(t('Thanks for your review!')); } catch (e) { Alert.alert(t('Could not post'), e instanceof Error ? e.message : ''); }
          }} />
        </Card>
      ) : null}
      {msg ? <Muted>{msg}</Muted> : null}
      {!active ? <Button variant="primary" title={t('Book again')} onPress={() => router.push({ pathname: '/book/[slug]', params: { slug: b.shopSlug, serviceId: b.serviceId, barberId: b.barberId } })} /> : null}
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
