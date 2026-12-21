import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/session';
import { LoginPanel } from './LoginPanel';
import { getI18n } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Sign in') };
}

const safeNext = (n?: string) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/');

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return (
    <div className="container narrow page">
      <div className="card" style={{ maxWidth: 440, margin: '24px auto' }}>
        <LoginPanel next={next} />
      </div>
    </div>
  );
}
