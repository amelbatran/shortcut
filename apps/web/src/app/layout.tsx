import type { Metadata, Viewport } from 'next';
import './globals.css';
import { getI18n } from '@/lib/i18n';
import { I18nProvider } from '@/lib/i18n-client';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: t('Shortcut: book your next cut'), template: '%s · Shortcut' },
    description: t('Find a barbershop near you, see real availability and book in seconds.'),
  };
}

export const viewport: Viewport = { themeColor: '#961a0c', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, dir } = await getI18n();
  return (
    <html lang={locale} dir={dir}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet" />
      </head>
      <body><I18nProvider locale={locale}>{children}</I18nProvider></body>
    </html>
  );
}
