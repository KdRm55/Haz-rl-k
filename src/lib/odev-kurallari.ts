/**
 * Ödev defteri kuralları (veritabanı bağlantısı yok): işaret ve puan okuma, öğrenci özeti,
 * "Ödev Defteri" uygulamasının Excel çıktısını okuma. Sunucu, hoca ekranı ve aktarım betiği ortak kullanır.
 */
import { basNorm } from './metin';

/** arti: + yaptı, Y yarım, - yapmadı · not: 0–max arası puan */
export type OdevTuru = 'arti' | 'not';
export const ISARET_ADI: Record<string, string> = { '+': 'Yaptı', Y: 'Yarım', '-': 'Yapmadı' };

const YAPTI = ['+', 'YAPTI', 'VAR', 'EVET', '1', '✓', '✔'];
const YARIM = ['Y', 'YARIM', 'EKSIK', '0,5', '0.5', '½'];
const YAPMADI = ['-', '–', 'YAPMADI', 'YOK', 'X', '0', 'HAYIR'];

/**
 * Hücredeki değeri saklanacak biçime çevirir: '+', 'Y', '-', puan ("85", "72.5") ya da '' (boş).
 * Geçersizse null döner.
 */
export function odevDegerOku(ham: unknown, tur: OdevTuru, max: number): string | null {
  const s = String(ham ?? '').trim();
  if (!s) return '';
  if (tur === 'arti') {
    const k = s.length <= 3 && /[\d.,]/.test(s) ? s : basNorm(s);
    if (YAPTI.includes(k)) return '+';
    if (YARIM.includes(k)) return 'Y';
    if (YAPMADI.includes(k)) return '-';
    return null;
  }
  if (!/^\d+([.,]\d+)?$/.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  if (n > max) return null;
  return String(Math.round(n * 100) / 100);
}

/** Ekranda gösterim: puanlarda ondalık virgül. */
export const odevDegerGoster = (d: string | undefined) => (d ? d.replace('.', ',') : '');

/** "+/-" ödevlerinde yapılan sayısı (+ = 1, Y = 0,5); notlarda 100'lük ölçeğe çevrilmiş ortalama. */
export function odevOzeti(liste: { tur: OdevTuru; max: number; deger?: string }[]) {
  const arti = liste.filter(x => x.tur === 'arti'), not = liste.filter(x => x.tur === 'not' && x.deger);
  const yapti = arti.reduce((t, x) => t + (x.deger === '+' ? 1 : x.deger === 'Y' ? 0.5 : 0), 0);
  const puanlar = not.map(x => (Number(x.deger) / (x.max || 100)) * 100);
  return {
    yapti, artiSayi: arti.length, artiIsaretli: arti.filter(x => x.deger).length,
    notOrt: puanlar.length ? Math.round((puanlar.reduce((t, x) => t + x, 0) / puanlar.length) * 10) / 10 : null,
    notSayi: puanlar.length, notToplam: liste.filter(x => x.tur === 'not').length
  };
}

/** YYYY-AA-GG, GG.AA.YYYY ya da Excel seri sayısı → YYYY-AA-GG; okunamazsa ''. */
export function odevTarihOku(ham: unknown): string {
  const s = String(ham ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Math.round((Number(s) - 25569) * 86400000)).toISOString().slice(0, 10);
  return '';
}

/* ---------- "Ödev Defteri" Excel sayfası ---------- */
export type DefterOdevi = { sutun: number; baslik: string; tarih: string; tur: OdevTuru; max: number };
export type DefterSayfasi = {
  sayfa: string; sube: string; odevler: DefterOdevi[];
  ogrenciler: { satir: number; no: string; ad: string; degerler: string[] }[];   // degerler: odevler ile aynı sırada
  hatalar: { satir: number; no: string; ad: string; odev: string; deger: string }[];
};

/**
 * Ödev Defteri sayfası: 1. satır "Ödev | şube adı | ödev adları…", 2. satır tarih, 3. satır tür ("+/-" ya da "Not/100"),
 * 4. satır "No | Ad Soyad", sonra öğrenciler. "özet" türündeki sütunlar (Yaptı, Not ort.) atlanır. Biçim tutmazsa null.
 */
export function defterSayfasiOku(sayfa: string, satirlar: string[][]): DefterSayfasi | null {
  const h = (i: number, j: number) => String(satirlar[i]?.[j] ?? '').trim();
  if (basNorm(h(0, 0)) !== 'ODEV' || basNorm(h(1, 0)) !== 'TARIH' || basNorm(h(2, 0)) !== 'TUR') return null;
  const odevler: DefterOdevi[] = [];
  const genislik = Math.max(...satirlar.slice(0, 3).map(r => r?.length ?? 0));
  for (let j = 2; j < genislik; j++) {
    const baslik = h(0, j), turHam = basNorm(h(2, j)).replace(/\s/g, '');
    if (!baslik || turHam === 'OZET') continue;
    const not = turHam.match(/^NOT(?:\/(\d+))?$/);
    if (turHam !== '+/-' && !not) continue;
    odevler.push({ sutun: j, baslik, tarih: odevTarihOku(h(1, j)), tur: not ? 'not' : 'arti', max: not ? Number(not[1] || 100) : 0 });
  }
  const bas = basNorm(h(3, 0)) === 'NO' ? 4 : 3;
  const ogrenciler: DefterSayfasi['ogrenciler'] = [], hatalar: DefterSayfasi['hatalar'] = [];
  for (let i = bas; i < satirlar.length; i++) {
    const no = h(i, 0).replace(/\s/g, ''), ad = h(i, 1);
    if (!no && !ad) continue;
    const degerler = odevler.map(o => {
      const d = odevDegerOku(h(i, o.sutun), o.tur, o.max);
      if (d == null) { hatalar.push({ satir: i + 1, no, ad, odev: o.baslik, deger: h(i, o.sutun) }); return ''; }
      return d;
    });
    ogrenciler.push({ satir: i + 1, no, ad, degerler });
  }
  return { sayfa, sube: h(0, 1) || sayfa, odevler, ogrenciler, hatalar };
}

/** Sayfa adından dersi tahmin eder ("KIRAAT A ŞUBESİ" → "Kıraat"): adı geçen en uzun ders. */
export function dersTahmini(metin: string, dersler: string[]) {
  const n = (s: string) => basNorm(s).replace(/[^A-Z0-9]+/g, ' ').trim();
  const m = ' ' + n(metin) + ' ';
  return dersler.filter(d => n(d) && m.includes(' ' + n(d) + ' ')).sort((a, b) => b.length - a.length)[0] ?? '';
}
