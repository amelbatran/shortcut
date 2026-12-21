import { router } from 'expo-router';
import { ShopRow } from '@/components/ShopRow';
import { Button, Empty, Loading, Screen } from '@/components/ui';
import type { ShopCard } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { useI18n } from '@/lib/i18n';

export default function Saved() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { data, loading } = useApi<{ shops: ShopCard[] }>(user ? '/api/v1/favorites' : null);
  if (!user) return <Screen><Empty>{t('Sign in to save your favourite shops.')}</Empty><Button title={t('Sign in')} onPress={() => router.push('/login')} /></Screen>;
  return (
    <Screen>
      {loading && !data ? <Loading /> : null}
      {data?.shops.length === 0 ? <Empty>{t('Tap the heart on a shop to save it here.')}</Empty> : null}
      {data?.shops.map((shop, i) => <ShopRow key={shop.id} shop={shop} index={i} />)}
    </Screen>
  );
}
