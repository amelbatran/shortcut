import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatDistance, formatPrice } from '@shortcut/core';
import type { ShopCard } from '@/lib/api';
import { fmt } from '@/lib/time';
import { colors } from '@/theme';
import { s, Tile } from './ui';

export function ShopRow({ shop, index }: { shop: ShopCard; index: number }) {
  const next = shop.nextFreeAt;
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(`/shop/${shop.slug}`)} style={[s.card, s.row, { padding: 12 }]}>
      <Tile name={shop.name} index={index} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontWeight: '600', fontSize: 15, color: colors.ink }} numberOfLines={1}>{shop.name}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>
          {shop.rating ? <Text style={{ color: colors.ink, fontWeight: '600' }}>★ {shop.rating.toFixed(1)} </Text> : 'New '}
          {shop.rating ? `(${shop.reviewCount}) ` : ''}· {shop.distanceKm != null ? formatDistance(shop.distanceKm) : shop.city}
        </Text>
        <Text style={{ fontSize: 13, color: colors.ok, fontWeight: '500' }}>
          {next ? `Next free: ${fmt.isToday(next, shop.timezone) ? 'Today' : fmt.day(next, shop.timezone)} ${fmt.time(next, shop.timezone)}` : 'No free times this week'}
        </Text>
      </View>
      {shop.minPriceCents != null ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 12, color: colors.muted }}>from</Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>{formatPrice(shop.minPriceCents, shop.currency)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
