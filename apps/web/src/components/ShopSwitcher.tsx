'use client';

import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n-client';

export function ShopSwitcher({ current, shops }: { current: string; shops: { id: string; name: string }[] }) {
  const router = useRouter();
  const { t } = useI18n();
  if (shops.length < 2) return <div className="switcher strong">{shops.find((s) => s.id === current)?.name}</div>;
  return (
    <label>
      <span className="sr-only">{t('Switch shop')}</span>
      <select value={current} onChange={(e) => router.push(`/dashboard/${e.target.value}`)}>
        {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
}
