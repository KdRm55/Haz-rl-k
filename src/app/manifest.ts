import type { MetadataRoute } from 'next';

/** Uygulama bildirimi: site telefona "uygulama" olarak eklenebilir (Android'de Chrome, iPhone'da Safari > Ana Ekrana Ekle). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Sinop İlahiyat Fakültesi — Arapça Hazırlık',
    short_name: 'Hazırlık',
    description: 'Sınıf, ders programı, sınavlar, devamsızlık ve ödevler',
    lang: 'tr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#2e3192',
    icons: [
      { src: '/uygulama/ikon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/uygulama/ikon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/uygulama/ikon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ],
    shortcuts: [
      { name: 'Öğretim elemanı', url: '/hoca', icons: [{ src: '/uygulama/ikon-192.png', sizes: '192x192' }] },
      { name: 'Yönetim', url: '/yonetim', icons: [{ src: '/uygulama/ikon-192.png', sizes: '192x192' }] }
    ]
  };
}
