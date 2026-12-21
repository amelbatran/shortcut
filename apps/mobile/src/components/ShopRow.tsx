import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatDistance } from '@shortcut/core';
import type { ShopCard } from '@/lib/api';
import { isToday } from '@/lib/time';
import { useI18n } from '@/lib/i18n';
import { colors } from '@/theme';
import { s, Tile } from './ui';

export function ShopRow({ shop, index }: { shop: ShopCard; index: number }) {
  const { t, date, price, locale } = useI18n();
  const next = shop.nextFreeAt;
  const distance = shop.distanceKm != null ? formatDistance(shop.distanceKm, 'km').replace(' km', locale === 'ar' ? ' كم' : ' km') : shop.city;
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(`/shop/${shop.slug}`)} style={[s.card, s.row, { padding: 12 }]}>
      <Tile name={shop.name} index={index} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontWeight: '600', fontSize: 15, color: colors.ink }} numberOfLines={1}>{shop.name}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>
          {shop.rating ? <Text style={{ color: colors.ink, fontWeight: '600' }}>★ {shop.rating.toFixed(1)} </Text> : `${t('New')} `}
          {shop.rating ? `(${shop.reviewCount}) ` : ''}· {distance}
        </Text>
        <Text style={{ fontSize: 13, color: colors.ok, fontWeight: '500' }}>
          {next
            ? t('Next free: {when}', { when: `${isToday(next, shop.timezone) ? t('Today') : date.day(next, shop.timezone)} ${date.time(next, shop.timezone)}` })
            : t('No free times this week')}
        </Text>
      </View>
      {shop.minPriceCents != null ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 12, color: colors.muted }}>{t('from')}</Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>{price(shop.minPriceCents, shop.currency)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
