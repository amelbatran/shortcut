import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { getI18n } from '@/lib/i18n';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getI18n();
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <footer className="container muted" style={{ padding: '0 20px 96px', fontSize: 14 }}>
        <Link href="/privacy">{t('Privacy policy')}</Link>
      </footer>
    </>
  );
}
