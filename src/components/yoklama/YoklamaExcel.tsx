'use client';

/** Hoca ekranı · Yoklama: girilen yoklamaların sınıf sınıf, ders ders Excel'i (bütün haftalar). */
import { useState } from 'react';
import { yoklamaExcelIslemi } from '@/app/hoca/islemler';
import type { Sonuc } from '@/lib/islem-sonucu';

export function YoklamaExcel({ hoca, yetkiHatasi }: { hoca: string; yetkiHatasi: (r: Sonuc<unknown>) => boolean }) {
  const [durum, setDurum] = useState('');
  const [calisiyor, setCalisiyor] = useState(false);

  async function indir() {
    if (!hoca) { setDurum('Önce yukarıdan öğretim elemanını seçin.'); return; }
    setCalisiyor(true); setDurum('Yoklamalar okunuyor…');
    try {
      const r = await yoklamaExcelIslemi(hoca, '');
      if (yetkiHatasi(r)) return;
      if (!r.ok) { setDurum(r.hata); return; }
      if (!r.veri.sayfalar.length) { setDurum(`${r.veri.teacher} adına girilmiş yoklama yok.`); return; }
      const { yoklamaExcelIndir } = await import('@/lib/yoklama-excel');
      await yoklamaExcelIndir(r.veri);
      setDurum(`İndirildi: ${r.veri.sayfalar.map(s => s.sinif + ' · ' + s.ders).join(', ')}.`);
    } catch (e) {
      console.error(e);
      setDurum('Excel oluşturulamadı: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setCalisiyor(false); }
  }

  return (
    <details className="yk-telafi yk-dokum">
      <summary>Yoklama Excel&apos;i (ders ders, bütün haftalar)</summary>
      <p className="yk-dokum-not">Girdiğiniz bütün yoklamalar tek Excel dosyasında: her sınıfın her dersi ayrı sayfada, sütunlar hafta hafta ders oturumları. Hücrede gelinmeyen ders saati (0, 1, 2) ya da izinli (İ) yazar. Dönem başlangıcından bugüne kadar alınır.</p>
      <div className="yk-form">
        <div className="field"><button className="btn btn-primary" type="button" disabled={calisiyor} onClick={indir}>{calisiyor ? 'Hazırlanıyor…' : 'Excel indir'}</button></div>
      </div>
      {durum && <div className="yk-dokum-durum" role="status" aria-live="polite">{durum}</div>}
    </details>
  );
}
