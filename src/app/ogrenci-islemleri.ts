'use server';

import { donemSonuclari } from '@/lib/donem-sinav';
import { KullaniciHatasi, YetkiHatasi } from '@/lib/hata';
import { ogrenciOnlineKatil, ogrenciOnlinePencere, type OgrenciOnlinePencere } from '@/lib/online-yoklama';
import { optikOgrenci, type OgrenciOptigi } from '@/lib/optik-yonetim';
import type { DonemSonucu } from '@/lib/tipler';

/** Giriş yapmış öğrencinin dönem sınavı puanları. */
export async function donemSonuclariIslemi(): Promise<DonemSonucu> {
  try {
    return await donemSonuclari();
  } catch (e) {
    if (e instanceof YetkiHatasi) return { ok: false, mesaj: 'Oturumun kapanmış. Sayfayı yenileyip yeniden giriş yap.' };
    console.error(e);
    return { ok: false, mesaj: 'Sunucuya ulaşılamadı. Birkaç saniye sonra tekrar dene.' };
  }
}

/** Giriş yapmış öğrencinin yayınlanmış optikleri ve cevap anahtarları (yalnızca kendi optiği). */
export async function optiklerimIslemi(): Promise<{ ok: true; optikler: OgrenciOptigi[] } | { ok: false; mesaj: string }> {
  try {
    return { ok: true, optikler: await optikOgrenci() };
  } catch (e) {
    if (e instanceof YetkiHatasi) return { ok: false, mesaj: 'Oturumun kapanmış. Sayfayı yenileyip yeniden giriş yap.' };
    console.error(e);
    return { ok: false, mesaj: 'Sunucuya ulaşılamadı. Birkaç saniye sonra tekrar dene.' };
  }
}

/** Öğrencinin sınıfı için şu an açık online yoklama penceresi (yoksa null). */
export async function onlinePencereIslemi(): Promise<{ ok: true; pencere: OgrenciOnlinePencere } | { ok: false; mesaj: string }> {
  try {
    return { ok: true, pencere: await ogrenciOnlinePencere() };
  } catch (e) {
    if (e instanceof YetkiHatasi) return { ok: false, mesaj: 'Oturumun kapanmış. Sayfayı yenileyip yeniden giriş yap.' };
    console.error(e);
    return { ok: false, mesaj: 'Sunucuya ulaşılamadı. Birkaç saniye sonra tekrar dene.' };
  }
}

/** Online yoklamaya katılım: ekrandaki kod + el yazısıyla öğrenci numarası. */
export async function onlineKatilIslemi(p: { id: number; kod: string; yazi: unknown }): Promise<{ ok: boolean; mesaj: string }> {
  try {
    return { ok: true, ...(await ogrenciOnlineKatil(p)) };
  } catch (e) {
    if (e instanceof YetkiHatasi) return { ok: false, mesaj: 'Oturumun kapanmış. Sayfayı yenileyip yeniden giriş yap.' };
    if (e instanceof KullaniciHatasi) return { ok: false, mesaj: e.message };
    console.error(e);
    return { ok: false, mesaj: 'Sunucuya ulaşılamadı. Birkaç saniye sonra tekrar dene.' };
  }
}
