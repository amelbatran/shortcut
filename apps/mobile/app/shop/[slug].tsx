import { Linking, Pressable, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { initials } from '@shortcut/core';
import { Button, Card, ErrorText, H1, H2, Loading, Muted, Screen, s, Tile } from '@/components/ui';
import { api, type Storefront } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/theme';

export default function Shop() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const { t, tn, date, price, duration } = useI18n();
  const { data, error, reload } = useApi<Storefront>(`/api/v1/shops/${slug}`);
  if (error) return <Screen><ErrorText>{error}</ErrorText></Screen>;
  if (!data) return <Screen><Loading /></Screen>;
  const { shop } = data;

  async function toggleSave() {
    if (!user) return router.push('/login');
    await api(`/api/v1/favorites/${shop.id}`, { method: 'POST', body: {} });
    await reload();
  }

  return (
    <Screen footer={<Button title={t('Book an appointment')} variant="primary" onPress={() => router.push(`/book/${shop.slug}`)} />}>
      <Stack.Screen options={{ title: shop.name, headerRight: () => <Button small variant="outline" title={data.isFavorite ? t('Saved') : t('Save')} onPress={toggleSave} /> }} />
      <Card dark style={{ gap: 12 }}>
        <View style={s.row}>
          <Tile name={shop.name} index={1} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.onInk, fontSize: 24, fontWeight: '700' }}>{shop.name}</Text>
            <Text style={{ color: colors.mutedOnInk, fontSize: 13 }}>{data.rating ? `★ ${data.rating.toFixed(1)} (${tn('{n} reviews', data.reviewCount)})` : t('New on Shortcut')}</Text>
          </View>
        </View>
        <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name}, ${shop.addressLine}, ${shop.city}`)}`)}>
          <Text style={{ color: colors.mutedOnInk, fontSize: 13 }}>{shop.addressLine}, {shop.city} · {tn('{n} barbers', data.barbers.length)}</Text>
        </Pressable>
      </Card>

      <H2>{t('Services')}</H2>
      {data.services.map((svc) => (
        <View key={svc.id} style={[s.card, s.row]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '600', color: colors.ink }}>{svc.name}</Text>
            <Muted small>{duration(svc.durationMin)} · {price(svc.priceCents, shop.currency)}</Muted>
          </View>
          <Button small variant="outline" title={t('Book')} onPress={() => router.push({ pathname: '/book/[slug]', params: { slug: shop.slug, serviceId: svc.id } })} />
        </View>
      ))}

      <H2>{t('Barbers')}</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {data.barbers.map((b, i) => (
          <Pressable key={b.id} onPress={() => router.push({ pathname: '/book/[slug]', params: { slug: shop.slug, barberId: b.id } })} style={{ alignItems: 'center', gap: 6, width: 72 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: i === 0 ? colors.ink : colors.line, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: i === 0 ? colors.onInk : colors.ink, fontWeight: '600', fontSize: 17 }}>{initials(b.displayName)}</Text>
            </View>
            <Text style={{ fontSize: 13, fontWeight: '500', color: colors.ink }}>{b.displayName}</Text>
          </Pressable>
        ))}
      </View>

      {data.reviews.length ? <H2>{t('Reviews')}</H2> : null}
      {data.reviews.slice(0, 5).map((r) => (
        <Card key={r.id} style={{ gap: 4 }}>
          <Text style={{ fontWeight: '600', color: colors.ink }}>{'★'.repeat(r.rating)} {r.clientName}</Text>
          <Text style={{ color: colors.ink }}>{r.comment}</Text>
        </Card>
      ))}

      <H2>{t('Hours')}</H2>
      <Card style={{ gap: 6 }}>
        {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
          const h = data.hours.find((x) => x.weekday === wd);
          return (
            <View key={wd} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Muted>{date.weekday(wd, 'short')}</Muted>
              <Text style={{ color: colors.ink }}>{h ? `${date.clock(h.open)} – ${date.clock(h.close)}` : t('Closed')}</Text>
            </View>
          );
        })}
      </Card>
      {shop.description ? <Muted>{shop.description}</Muted> : null}
    </Screen>
  );
}
