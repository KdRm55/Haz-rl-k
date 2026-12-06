import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Sinop İlahiyat Fakültesi - Sınıf Sorgulama',
  description: 'Sinop İlahiyat Fakültesi Arapça Hazırlık Programı',
  // iPhone'da Safari > Paylaş > Ana Ekrana Ekle ile uygulama gibi açılır
  appleWebApp: { capable: true, title: 'Hazırlık', statusBarStyle: 'default' }
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#2e3192' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
