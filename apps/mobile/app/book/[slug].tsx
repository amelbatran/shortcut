import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { requiredOnlineCents } from '@shortcut/core';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { DateTime } from 'luxon';
import { Button, Chip, Empty, ErrorText, Eyebrow, Loading, Muted, Screen, s } from '@/components/ui';
import { api, ApiError, type Booking, type Slot, type Storefront } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { colors } from '@/theme';
import { useI18n } from '@/lib/i18n';

const ANY = 'any';

export default function Book() {
  const params = useLocalSearchParams<{ slug: string; serviceId?: string; barberId?: string; rescheduleId?: string }>();
  const { user } = useAuth();
  const { t, date: dates, price, duration, tag } = useI18n();
  const { data } = useApi<Storefront>(`/api/v1/shops/${params.slug}`);
  const zone = data?.shop.timezone ?? 'UTC';
  const today = useMemo(() => DateTime.now().setZone(zone).startOf('day'), [zone]);
  const [serviceId, setServiceId] = useState(params.serviceId ?? '');
  const [barberId, setBarberId] = useState(params.barberId ?? ANY);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [payOnline, setPayOnline] = useState(false);

  useEffect(() => {
    if (!data) return;
    if (!serviceId) {
      const forBarber = data.barbers.find((b) => b.id === params.barberId);
      setServiceId(data.services.find((x) => !forBarber || forBarber.serviceIds.includes(x.id))?.id ?? '');
    }
    if (!date) setDate(today.toISODate()!);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadSlots() {
    if (!data || !serviceId || !date) return;
    setSlots(null);
    setPicked(null);
    const qs = new URLSearchParams({ serviceId, date });
    if (barberId !== ANY) qs.set('barberId', barberId);
    if (params.rescheduleId) qs.set('excludeBookingId', params.rescheduleId);
    try {
      setSlots((await api<{ slots: Slot[] }>(`/api/v1/shops/${data.shop.id}/availability?${qs}`)).slots);
    } catch (e) {
      setSlots([]);
      setError(e instanceof Error ? e.message : t('Could not load times'));
    }
  }
  useEffect(() => {
    void loadSlots();
  }, [serviceId, barberId, date, data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Screen><Loading /></Screen>;
  const service = data.services.find((x) => x.id === serviceId);
  const barbers = data.barbers.filter((b) => b.serviceIds.includes(serviceId));
  const days = Array.from({ length: Math.min(data.shop.policy.bookingWindowDays, 21) }, (_, i) => today.plus({ days: i }));

  const payMode = params.rescheduleId || !data.onlinePayments ? 'off' : (data.shop.policy.onlinePayment ?? 'off');
  const payNowCents = service && payMode !== 'off' ? requiredOnlineCents(service.priceCents, { onlinePayment: payMode, depositPercent: data.shop.policy.depositPercent ?? 30 }) : 0;
  const payNote =
    payMode === 'full' ? t('Pay online to book')
    : payMode === 'deposit' ? t('Pay {amount} now to hold your time, the rest at the shop', { amount: price(payNowCents, data.shop.currency) })
    : payMode === 'optional' && payOnline ? null
    : t('Pay at the shop');

  async function confirm() {
    if (!picked || !data) return;
    if (!user) return router.push('/login');
    setBusy(true);
    setError(null);
    try {
      const body = { startsAt: picked, ...(barberId !== ANY ? { barberId } : {}) };
      const r = params.rescheduleId
        ? await api<{ booking: Booking }>(`/api/v1/bookings/${params.rescheduleId}/reschedule`, { method: 'POST', body })
        : await api<{ booking: Booking }>('/api/v1/bookings', { method: 'POST', body: { ...body, shopId: data.shop.id, serviceId, notes, payOnline } });
      router.replace(`/booking/${r.booking.id}`);
      // The payment page opens in the browser and comes back to shortcut://booking/<id>.
      if (r.booking.checkoutUrl) await Linking.openURL(r.booking.checkoutUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not book'));
      if (e instanceof ApiError && e.code === 'slot_taken') void loadSlots();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Muted small>
              {service ? `\u2068${service.name}\u2069 · ${duration(service.durationMin)}` : ''}
              {picked ? ` · ${dates.dayTime(picked, zone)}` : ''}
            </Muted>
            {service ? <Text style={{ fontWeight: '600', color: colors.ink }}>{price(service.priceCents, data.shop.currency)}</Text> : null}
          </View>
          <Button
            variant="primary"
            title={!user ? t('Sign in to book') : params.rescheduleId ? t('Move booking') : payNowCents > 0 ? t('Continue to payment · {amount}', { amount: price(payNowCents, data.shop.currency) }) : data.shop.policy.autoConfirm ? t('Confirm booking') : t('Request booking')}
            onPress={confirm}
            busy={busy}
            disabled={!picked && Boolean(user)}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: params.rescheduleId ? t('Move booking') : data.shop.name }} />
      {!params.rescheduleId ? (
        <>
          <Eyebrow>{t('Service')}</Eyebrow>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {data.services.map((x) => <Chip key={x.id} label={`\u2068${x.name}\u2069 · ${price(x.priceCents, data.shop.currency)}`} on={x.id === serviceId} onPress={() => setServiceId(x.id)} />)}
          </ScrollView>
        </>
      ) : null}
      <Eyebrow>{t('Barber')}</Eyebrow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label={t('Any available')} on={barberId === ANY} onPress={() => setBarberId(ANY)} />
        {barbers.map((b) => <Chip key={b.id} label={b.displayName} on={b.id === barberId} onPress={() => setBarberId(b.id)} />)}
      </ScrollView>
      <Eyebrow>{t('Date')}</Eyebrow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {days.map((d) => {
          const iso = d.toISODate()!;
          const on = iso === date;
          return (
            <Pressable key={iso} onPress={() => setDate(iso)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={d.setLocale(tag).toFormat('cccc d LLLL')}
              style={{ width: 48, height: 64, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : colors.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 11, color: on ? colors.onInk : colors.ink }}>{d.setLocale(tag).toFormat('ccc')}</Text>
              <Text style={{ fontSize: 18, fontWeight: '700', color: on ? colors.onInk : colors.ink }}>{d.setLocale(tag).toFormat('d')}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Eyebrow>{t('Available times')}</Eyebrow>
      {slots === null ? <Loading /> : slots.length === 0 ? <Empty>{t('No free times on this day. Try another day.')}</Empty> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {slots.map((slot) => {
            const on = picked === slot.startsAt;
            return (
              <Pressable key={slot.startsAt} onPress={() => setPicked(slot.startsAt)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={{ width: '31%', minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: on ? colors.onInk : colors.ink, fontWeight: '500' }}>{dates.time(slot.startsAt, zone)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!params.rescheduleId ? (
        <View style={{ gap: 6 }}>
          <Eyebrow>{t('Notes for the barber')}</Eyebrow>
          <TextInput style={[s.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={500} value={notes} onChangeText={setNotes} placeholder={t('Optional')} placeholderTextColor={colors.muted} accessibilityLabel={t('Notes for the barber')} />
        </View>
      ) : null}
      {payMode === 'optional' && service ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Switch value={payOnline} onValueChange={setPayOnline} accessibilityLabel={t('Pay online now')} />
          <Text style={{ flex: 1, color: colors.ink }}>{t('Pay {amount} online now (card or wallet)', { amount: price(service.priceCents, data.shop.currency) })}</Text>
        </View>
      ) : null}
      <Muted small>
        {t('Free cancellation up to {n} hours before', { n: data.shop.policy.cancelWindowHours })}
        {payNote ? ` · ${payNote}` : ''}
      </Muted>
    </Screen>
  );
}
