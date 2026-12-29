import type { Metadata, Viewport } from 'next';
import { AnalyticsProvider } from '@/components/AnalyticsProvider';
import { Footer } from '@/components/Footer';
import { OfflineSync } from '@/components/OfflineSync';
import { Splash } from '@/components/Splash';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Garpa Amigo', template: '%s · Garpa Amigo' },
  description: 'Dividí los gastos del viaje, la salida o la casa sin pelearte. Sin registrarte, en pesos y dólares.',
  authors: [{ name: 'Flor' }],
  creator: 'Flor',
  applicationName: 'Garpa Amigo',
  // Netlify define URL en el build; así la vista previa en WhatsApp usa la dirección real.
  metadataBase: new URL(process.env.URL ?? 'http://localhost:3000'),
  openGraph: {
    type: 'website',
    locale: 'es_AR',
    siteName: 'Garpa Amigo',
    title: 'Garpa Amigo · Dividí los gastos sin pelearte',
    description: 'Viajes, salidas, la casa compartida. Sin registrarte, en pesos y dólares, y anda sin señal.',
    images: [{ url: '/brand/logo.png', alt: 'Garpa Amigo' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0369a1',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // El script del splash marca <html> antes de que arranque React.
    <html lang="es-AR" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <Splash />
        <AnalyticsProvider />
        <OfflineSync />
        <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4">
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
